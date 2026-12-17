import { referenciaAcessorio } from "@/lib/etiquetaAcessorio";
import { Dialog, DialogHeader, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useFichasVisiveis } from "@/hooks/useFichasVisiveis";
import { countActiveFilters } from "@/lib/productFilterLogic";
import { lazy, useEffect, useRef } from "react";
import { cadastroFiliais, FILIAIS_PILOTO, apenasMatriz, habilitarPiloto, perfilPronto, filaNova } from "@/lib/piloto";
import { useState, useMemo, useCallback } from "react";
import { Camera, Plus, Package, Pencil, Trash2, ShoppingCart, ImageDown, ZoomIn, Eye, Tag, FileDown } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { ModalImprimirEtiqueta } from "@/components/ModalImprimirEtiqueta";
// productImageFooter is used at save-time in ProductFormDialog
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/contexts/AuthContext";
import { AtacadoDialog } from "@/components/AtacadoDialog";
import { ProductImageDialog } from "@/components/pdv/ProductImageDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useFilial } from "@/contexts/FilialContext";
import { FilialSelector } from "@/components/FilialSelector";
import { useProducts, type DbProduct } from "@/hooks/useSupabaseData";
import { useProgressiveList } from "@/hooks/useProgressiveList";
import { ProductFormDialog } from "@/components/ProductFormDialog";
import { ProductFilters, useProductFilters, applyProductFilters, sortProducts, getStockLevel } from "@/components/ProductFilters";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { normalizeProductModelName } from "@/lib/productModel";

const PainelFiliais = lazy(()=>import("@/components/PainelFiliais"));
const EtiquetaMatriz = lazy(()=>import("@/components/EtiquetasMatriz").then(m=>({default:m.ReimprimirEtiqueta})));

export default function Produtos() {
  const [showForm, setShowForm] = useState(false);
  const [showAtacado, setShowAtacado] = useState(false);
  const [editingProduct, setEditingProduct] = useState<DbProduct | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<DbProduct | null>(null);
  const { selectedFilial, filiais } = useFilial();
  const { filters, setFilters } = useProductFilters("produtos");
  const { hasPermission, isAdmin, user, profile, loading, loadError } = useAuth();
  const isMobile = useIsMobile();
  const canCreate = hasPermission('produtos', 'create');
  const canEdit = hasPermission('produtos', 'edit');
  const canDelete = hasPermission('produtos', 'delete');
  const canManageAtacado = hasPermission('produtos', 'manage_atacado');
  const canExportImage = hasPermission('produtos', 'export_image');
  const [zoomImage, setZoomImage] = useState<{ url: string; name: string; category?: string; classificacao?: string; haste?: number; lente?: number; ponte?: number } | null>(null);
  const [etiquetaProduto, setEtiquetaProduto] = useState<DbProduct | null>(null);

  const canFilterCost = hasPermission('produtos', 'view_cost');
  const [amplo, solicitar] = useState(false);
  const pedirTudo = useCallback(()=>solicitar(true),[]);
  const indice = !amplo && countActiveFilters(filters,{canFilterCost})===0;
  const { data: products, refetch, loading: carregando } = useProducts(indice);
  const piloto = habilitarPiloto(import.meta.env.VITE_JOTS_PILOTO, isAdmin, user?.id, profile?.id, !!loading || !!loadError) && canCreate;

  // A conta comum não abre o painel de custos nem controla o PC da filial.
  const cadastroDaEquipe = !isAdmin && filaNova(selectedFilial) && canCreate && hasPermission("produtos","view") &&
    perfilPronto(import.meta.env.VITE_JOTS_PILOTO,user?.id,profile?.id,!!loading || !!loadError);
  const podeFotografar=piloto || cadastroDaEquipe;
  const [foto, abrirFoto] = useState("");
  const destino = FILIAIS_PILOTO.filter(id => (!cadastroFiliais || id!=="3") && (!apenasMatriz || id === "1") &&
    (selectedFilial === id || (selectedFilial === "all" && !apenasMatriz)) &&
    filiais.some(f=>f.id===id));
  const [painel, mostrarPainel] = useState(false);
  const filialDoPainel = piloto && destino.some(id=>id===selectedFilial);
  const etiquetaAcessorio=!!etiquetaProduto?.is_acessorio;
  const porFila=etiquetaProduto && filaNova(etiquetaProduto.filial_id) &&
    (!etiquetaAcessorio || (/^\d{8}$/.test(etiquetaProduto.referencia) && !etiquetaProduto.classificacao));
  useEffect(()=>{abrirFoto("");mostrarPainel(false)},[selectedFilial,user?.id]);
  function cadastrarNaFilial(id:string){
    pedirTudo();
    abrirFoto(id);
  }
  const botaoCadastro = "gap-1 px-2 text-xs sm:px-3 sm:text-sm bg-blue-600 hover:bg-blue-700 text-white";
  const getFilialName = (filialId: string) => filiais.find(f => f.id === filialId)?.name || filialId;


  const filtered = useMemo(
    () => sortProducts(applyProductFilters(products, filters, { canFilterCost }), filters.ordenacao),
    [products, filters, canFilterCost],
  );

  // Monta os cartões aos poucos: trocar de filial/filtro não remonta milhares de itens de uma vez.
  const { visible: indices, hasMore, sentinelRef, loadMore } = useProgressiveList(filtered, [selectedFilial, filters]);

  const {fichas:visibleProducts, fotos, pendente, falha, repetir} = useFichasVisiveis(indices);
  const [deleteCheck, setDeleteCheck] = useState<{ canDelete: boolean; reason?: string } | null>(null);

  const checkAndDelete = async (product: DbProduct) => {
    setDeletingProduct(product);
    // Check sales
    const { count: salesCount } = await (supabase as any)
      .from("venda_items")
      .select("id", { count: "exact", head: true })
      .eq("produto_id", product.id);
    if (salesCount && salesCount > 0) {
      setDeleteCheck({ canDelete: false, reason: "Este produto já possui vendas registradas e não pode ser excluído." });
      return;
    }
    // Check stock
    const { data: estoque } = await (supabase as any)
      .from("estoque")
      .select("quantidade")
      .eq("produto_id", product.id);
    const totalStock = (estoque || []).reduce((sum: number, e: any) => sum + (e.quantidade || 0), 0);
    if (totalStock > 0) {
      setDeleteCheck({ canDelete: false, reason: "Não é possível excluir um produto com estoque disponível." });
      return;
    }
    setDeleteCheck({ canDelete: true });
  };

  const handleDelete = async () => {
    if (!deletingProduct) return;
    const { error } = await (supabase as any).from("produtos").delete().eq("id", deletingProduct.id);
    if (error) { toast.error("Erro ao excluir produto"); } else { toast.success("Produto excluído"); }
    setDeletingProduct(null);
    setDeleteCheck(null);
  };

  const handleInactivate = async () => {
    if (!deletingProduct) return;
    const { error } = await (supabase as any).from("produtos").update({ status: "inativo" }).eq("id", deletingProduct.id);
    if (error) { toast.error("Erro ao inativar produto"); } else { toast.success("Produto inativado com sucesso"); }
    setDeletingProduct(null);
    setDeleteCheck(null);
  };

  const handleEdit = (product: DbProduct) => {
    setEditingProduct(product);
    setShowForm(true);
  };

  const handleFormClose = (open: boolean) => {
    setShowForm(open);
    if (!open) setEditingProduct(null);
  };

  const [marcados,marcar] = useState<Set<string>>(()=>new Set());
  const [progresso,informar] = useState("");
  const [arquivos,preparados] = useState<File[]>([]);
  const [pdf,escolherPdf] = useState(false);
  const [escolhendo,escolher] = useState(false);
  const [erroEnvio, explicar] = useState(false);
  const escopo = useRef(0);
  const selecionados = filtered.filter(p=>marcados.has(p.id));
  const limpar = () => {marcar(new Set()); escolher(false); preparados([]);};
  useEffect(()=>{
    escopo.current++;
    limpar();
    escolherPdf(false);
    informar("");
    return ()=>{escopo.current++};
  },[selectedFilial, filters, user?.id, canExportImage]);
  function alternar(id:string) {
    marcar(antes=>{
      const novo=new Set(antes);
      if(novo.has(id))novo.delete(id);else novo.add(id);
      return novo;
    });
    escolher(true);
  }
  async function exportar(tipo:"pdf"|"fotos", itens:DbProduct[]){
    if(!canExportImage || progresso || !itens.length)return;
    const versao=escopo.current;
    const atual=()=>versao===escopo.current;
    const status=(t:string)=>{if(atual())informar(t)};
    escolherPdf(false);
    status("Conferindo fotos…");
    try{
      const urls=await fotos(itens);
      if(!atual())return;
      if(!urls.length){toast.error("Não há fotos para exportar.");return}
      const avancar=(n:number)=>status("Preparando "+n+" de "+urls.length);
      if(tipo==="pdf"){
        const [{gerarCatalogoPdf},{saveAs}]=await Promise.all([import("@/lib/catalogoPdf"),import("file-saver")]);
        const {pdf:arquivo,paginas,falhas}=await gerarCatalogoPdf(urls,avancar);
        if(!atual())return;
        saveAs(arquivo,"catalogo-jots.pdf");
        if(falhas)toast.warning("PDF com "+paginas+" fotos. Falharam "+falhas+".");
        else toast.success("PDF gerado com "+paginas+" fotos.");
      }else{
        const {prepararFotos}=await import("@/lib/exportarFotos");
        const prontos=await prepararFotos(urls,avancar);
        if(!atual())return;
        explicar(false);
        preparados(prontos);
      }
    }catch{
      if(atual())toast.error("Não foi possível preparar as fotos. Confira a conexão e tente novamente.");
    }finally{status("")}
  }
  const n=selecionados.length;
  const podeCompartilhar=arquivos.length>0 && !!navigator.share && !!navigator.canShare?.({files:arquivos});
  async function compartilhar(){
    try{
      await navigator.share({files:arquivos,title:"Produtos JOTS"});
      preparados([]);
    }catch(e){if((e as Error).name!=="AbortError")explicar(true)}
  }
  const selecionarFotos=()=>{
    if(n)void exportar("fotos",selecionados);
    else {
      escolher(true);
      toast.info("Marque as fotos e toque em WhatsApp.");
    }
  };

  return (
    <div>
      <FilialSelector nomesMoveis={cadastroFiliais && filiais.length>1 ? {"1":"São Luís","2":"Teresina"} : undefined} />
      <div className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2">
          <div>
            <h1 className="text-title font-semibold tracking-tighter">Produtos</h1>
            <p className="text-ui text-muted-foreground">{filtered.length} produtos</p>
          </div>
          <div className="flex gap-2 flex-wrap items-center max-sm:contents">
            {canExportImage && (
              <Button size="sm" variant="outline" className="gap-1.5 max-sm:text-xs max-sm:px-1 text-[#25D366] hover:text-[#25D366]" onClick={selecionarFotos} disabled={!!progresso}>
                <WhatsAppIcon className="h-4 w-4" />
                {n ? "WhatsApp ("+n+")" : <span><span className="max-[379px]:hidden">Enviar por </span>WhatsApp</span>}
              </Button>
            )}
            {canExportImage && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={()=>escolherPdf(true)} disabled={!!progresso || !filtered.length}>
                <FileDown className="h-4 w-4" />
                Catálogo PDF
              </Button>
            )}
            {canManageAtacado && (
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setShowAtacado(true)}>
                <ShoppingCart className="h-4 w-4" />
                Atacado
              </Button>
            )}
            {filialDoPainel && <Button size="sm" variant={painel?"secondary":"outline"}
              className="gap-1.5 max-sm:order-last max-sm:col-span-2" aria-expanded={painel}
              aria-controls={"painel-"+selectedFilial} onClick={()=>{
                if(!painel) pedirTudo();
                mostrarPainel(!painel);
              }}>
              <Tag aria-hidden/> Etiquetas, linhas e custos
            </Button>}
            {canCreate && <div className="flex max-sm:col-span-2 max-sm:w-full items-center gap-2">
              <Button size="sm" className={botaoCadastro+" max-sm:flex-1"} onClick={() => { setEditingProduct(null); setShowForm(true); }}>
                <Plus aria-hidden/> Novo Produto
              </Button>
              {podeFotografar && destino.length>0 && <Button size="sm" className={botaoCadastro+" max-sm:flex-1"}
                onClick={()=>selectedFilial==="all"?abrirFoto("escolher"):cadastrarNaFilial(selectedFilial)}>
                <Camera aria-hidden/> Cadastrar por foto
              </Button>}
            </div>}
          </div>
        </div>

        <Dialog open={piloto && foto==="escolher" && selectedFilial==="all"} onOpenChange={o=>{if(!o)abrirFoto("")}}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader><DialogTitle>Cadastrar por foto</DialogTitle><DialogDescription>Em qual filial?</DialogDescription></DialogHeader>
            {destino.map(id=><Button key={id} onClick={()=>cadastrarNaFilial(id)}>{getFilialName(id)}</Button>)}
          </DialogContent>
        </Dialog>
        {podeFotografar && destino.length>0 && <PainelFiliais apenasCadastro={cadastroDaEquipe} podeVerCusto={canFilterCost} podeEditar={canEdit} key={user?.id} foto={destino.includes(foto as typeof destino[number])?foto:""} fecharFoto={()=>abrirFoto("")} filialAtual={selectedFilial} produtos={products} celular={isMobile} expandido={painel} carregando={carregando || (indice && !!import.meta.env.VITE_SUPABASE_URL?.trim())}
          atualizar={refetch} editar={handleEdit} />}
        {(products.length > 0 || carregando) && <ProductFilters aoAbrir={pedirTudo} filters={filters} onChange={setFilters} products={products} showSort />}

        {canExportImage && (escolhendo || !!progresso) && <div className="sticky top-0 z-20 bg-card border rounded-xl p-2 flex flex-wrap gap-2 items-center shadow-md">
          <span role="status" className="mr-auto text-sm px-1">{progresso || (n ? n+" foto"+(n===1?" selecionada":"s selecionadas") : "Marque as fotos nos produtos")}</span>
          {n>0 && <><Button size="sm" disabled={!!progresso} onClick={selecionarFotos}>WhatsApp ({n})</Button>
          <Button size="sm" variant="outline" disabled={!!progresso} onClick={()=>void exportar("pdf",selecionados)}>PDF ({n})</Button></>}
          <Button size="sm" variant="ghost" onClick={limpar} disabled={!!progresso}>{n?"Limpar":"Cancelar"}</Button>
        </div>}
        {canExportImage && <Dialog open={pdf} onOpenChange={escolherPdf}>
          <DialogContent className="max-w-sm"><DialogHeader>
            <DialogTitle>Catálogo PDF</DialogTitle>
            <DialogDescription>O catálogo usa as fotos da lista filtrada, inclusive de produtos fora da tela. Produtos sem foto ficam de fora.</DialogDescription>
          </DialogHeader>
          {!!n && <Button onClick={()=>void exportar("pdf",selecionados)}>Somente as selecionadas ({n})</Button>}
          {!n && <Button onClick={()=>{escolherPdf(false);escolher(true)}}>Escolher fotos</Button>}
          <Button variant="outline" onClick={()=>void exportar("pdf",filtered)}>Toda a lista ({filtered.length} produtos)</Button>
          </DialogContent>
        </Dialog>}
        {canExportImage && <Dialog open={arquivos.length>0} onOpenChange={o=>{if(!o)preparados([])}}>
          <DialogContent className="max-w-sm"><DialogHeader>
            <DialogTitle>Enviar por WhatsApp ({arquivos.length})</DialogTitle>
            <DialogDescription>{podeCompartilhar&&!erroEnvio?"Toque em Compartilhar e escolha o WhatsApp e a conversa.":"Baixe as fotos e anexe na conversa. Se receber um ZIP, extraia as imagens antes de anexar."}</DialogDescription>
          </DialogHeader>
          {podeCompartilhar&&!erroEnvio && <Button onClick={compartilhar}>Compartilhar</Button>}
          <Button variant="outline" onClick={async()=>{
            try{const {baixarFotos}=await import("@/lib/exportarFotos");await baixarFotos(arquivos)}
            catch{toast.error("Erro ao baixar as fotos.")}
          }}>{arquivos.length===1?"Baixar foto":"Baixar fotos em ZIP"}</Button>
          <a href={isMobile?"https://wa.me/":"https://web.whatsapp.com/"} target="_blank" rel="noopener noreferrer" className="text-center text-sm text-primary underline">Abrir WhatsApp para anexar</a>
          </DialogContent>
        </Dialog>}
        {carregando && !products.length ? <p role="status">Carregando produtos…</p> : filtered.length > 0 ? (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {visibleProducts.map(product => {
              const productName = normalizeProductModelName(product.model) || product.referencia;
              return (
                <div key={product.id} className="rounded-lg shadow-card bg-card p-3 group hover:shadow-md transition-shadow relative [content-visibility:auto] [contain-intrinsic-size:auto_320px]">
                  <div className="flex items-center gap-1 mb-2 empty:hidden">
                    {canExportImage && product.image_url && <button type="button"
                      aria-label={"Selecionar "+productName+" "+(product.classificacao||"")}
                      aria-pressed={marcados.has(product.id)} disabled={!!progresso} onClick={()=>alternar(product.id)}
                      className="rounded-md border px-2 py-1.5 bg-card text-xs font-medium shadow aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                      {marcados.has(product.id)?"✓ Marcada":"Selecionar"}
                    </button>}
                    <div className="ml-auto flex gap-1 empty:hidden">
                      {product.image_url && (
                        <Button variant="secondary" size="icon" className="h-7 w-7" title="Visualizar" onClick={() => setZoomImage({ url: product.image_url, name: productName, category: product.category, classificacao: (product as any).classificacao, haste: product.temple_size, lente: product.lens_size, ponte: product.bridge_size })}>
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canEdit && (
                        <Button variant="secondary" size="icon" className="h-7 w-7" onClick={() => handleEdit(product)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button variant="destructive" size="icon" className="h-7 w-7" onClick={() => checkAndDelete(product)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>

                  </div>
                  <div className="rounded-md bg-secondary flex items-center justify-center overflow-hidden [container-type:inline-size]">
                    {product.image_url ? (
                      <img src={product.image_url} alt={productName} loading="lazy" decoding="async" className="w-full h-auto min-h-[66.67cqw] max-h-[104cqw] object-contain" />
                    ) : (
                      <span className="aspect-[3/2] w-full grid place-items-center text-muted-foreground/30 text-title font-bold">{productName}</span>
                    )}
                  </div>
                  <div className="mt-3 flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <h3 className="text-ui font-semibold truncate">
                        {productName}
                        {(product as any).classificacao && <span className="ml-1 text-primary">({(product as any).classificacao})</span>}
                      </h3>
                      <p className="text-[10px] font-mono text-muted-foreground/60">{product.referencia}</p>
                      <p className="text-[10px] font-mono text-muted-foreground/60">{product.barcode}</p>
                      {!(product as any).is_acessorio && (product.cor_armacao || product.color) && (
                        <p className="text-caption text-muted-foreground">
                          {product.cor_armacao || product.color}
                          {product.material_aro && ` · ${product.material_aro}`}
                        </p>
                      )}
                      {(product as any).is_acessorio && (product as any).subcategoria_acessorio && (
                        <p className="text-caption text-muted-foreground">{(product as any).subcategoria_acessorio}</p>
                      )}
                      <div className="flex flex-wrap gap-1 mt-1">
                        {(product as any).estilo && <Badge variant="outline" className="text-caption">{(product as any).estilo}</Badge>}
                        {(product as any).categoria_idade && <Badge variant="outline" className="text-caption">{(product as any).categoria_idade}</Badge>}
                        {(product as any).genero && <Badge variant="outline" className="text-caption">{(product as any).genero}</Badge>}
                        
                        {(product as any).is_acessorio && <Badge variant="secondary" className="text-caption">Acessório</Badge>}
                      </div>
                      {selectedFilial === "all" && (
                        <p className="text-caption text-primary">{getFilialName(product.filial_id)}</p>
                      )}
                    </div>
                    <span className="text-ui font-medium tabular-nums text-primary whitespace-nowrap">
                      R$ {Number(product.retail_price)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    {!(product as any).is_acessorio ? (
                      <div className="flex gap-2 text-caption font-mono text-muted-foreground">
                        <span>{product.lens_size}mm</span>
                        <span>□</span>
                        <span>{product.bridge_size}mm</span>
                        <span>—</span>
                        <span>{product.temple_size}mm</span>
                      </div>
                    ) : (
                      <div />
                    )}
                    {(() => {
                      const level = getStockLevel(product.stock, 0);
                      return (
                        <Badge
                          variant={level === "out_of_stock" ? "destructive" : level === "critical" || level === "low" ? "outline" : "secondary"}
                          className={`text-caption tabular-nums ${level === "critical" ? "border-orange-500 text-orange-600" : level === "low" ? "border-warning text-warning" : ""}`}
                        >
                          {product.stock} un.
                          {level === "low" && " ⚠"}
                          {level === "critical" && " 🟠"}
                        </Badge>
                      );
                    })()}
                    {canExportImage && product.image_url && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-[#25D366] hover:text-[#25D366]"
                        title="Enviar imagem por WhatsApp"
                        onClick={(e) => { e.stopPropagation(); void exportar("fotos",[product]); }}
                      >
                        <WhatsAppIcon className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="Imprimir etiqueta"
                      onClick={(e) => { e.stopPropagation(); setEtiquetaProduto(product); }}
                    >
                      <Tag className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          {pendente ? falha ? <Button variant="outline" onClick={repetir}>Erro nas fichas. Tentar novamente</Button> : <p role="status">Carregando fichas…</p>
            : hasMore && <button type="button" className="w-full py-3 text-sm text-primary" ref={sentinelRef} onClick={loadMore}>Carregar mais · {visibleProducts.length} de {filtered.length}</button>}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Package className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-ui font-medium">Nenhum produto encontrado</p>
            <p className="text-caption mt-1">Tente ajustar os filtros ou cadastre um novo produto</p>
          </div>
        )}

        <ProductFormDialog open={showForm} onOpenChange={handleFormClose} product={editingProduct} />
        <AtacadoDialog open={showAtacado} onOpenChange={setShowAtacado} />
        {etiquetaProduto && (podeFotografar && (apenasMatriz?["1"]:["1","2","3"]).includes(etiquetaProduto.filial_id) && etiquetaProduto.barcode ?
          <EtiquetaMatriz fechar={()=>setEtiquetaProduto(null)} filial={etiquetaProduto.filial_id} novaFila={!!porFila && (etiquetaAcessorio || cadastroDaEquipe)} produtoMatriz={isMobile && (porFila || !etiquetaAcessorio) ? etiquetaProduto.id : undefined}
            item={{modelo:etiquetaAcessorio ? referenciaAcessorio(etiquetaProduto) : etiquetaProduto.referencia || etiquetaProduto.model,cor:etiquetaProduto.classificacao,
              barcode:etiquetaProduto.barcode,quantidade:1}}/> :
          <ModalImprimirEtiqueta
            open={!!etiquetaProduto}
            onClose={() => setEtiquetaProduto(null)}
            produto={{
              nome: etiquetaAcessorio?referenciaAcessorio(etiquetaProduto):etiquetaProduto.model || etiquetaProduto.referencia,
              codigoBarras: etiquetaProduto.barcode || etiquetaProduto.code,
            }}
          />
        )}
        {zoomImage && (
           <ProductImageDialog
            open={!!zoomImage}
            onOpenChange={(o) => { if (!o) setZoomImage(null); }}
            imageUrl={zoomImage.url}
            productName={zoomImage.name}
            category={zoomImage.category}
            classificacao={zoomImage.classificacao}
            haste={zoomImage.haste}
            lente={zoomImage.lente}
            ponte={zoomImage.ponte}
          />
        )}
        

        <AlertDialog open={!!deletingProduct} onOpenChange={(o) => { if (!o) { setDeletingProduct(null); setDeleteCheck(null); } }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {deleteCheck?.canDelete === false ? "Não é possível excluir" : "Excluir produto?"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {deleteCheck === null
                  ? "Verificando dependências..."
                  : deleteCheck.canDelete
                    ? `O produto "${deletingProduct?.referencia}" será removido permanentemente.`
                    : deleteCheck.reason}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              {deleteCheck?.canDelete === false ? (
                <AlertDialogAction onClick={handleInactivate} className="bg-amber-600 text-white hover:bg-amber-700">
                  Inativar Produto
                </AlertDialogAction>
              ) : deleteCheck?.canDelete ? (
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Excluir
                </AlertDialogAction>
              ) : null}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
