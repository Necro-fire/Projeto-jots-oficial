import { PONTE_PADRAO } from "@/data/productConstants";
import { supabase } from "@/integrations/supabase/client";
import { semAro, type Ficha } from "./cadastroFoto";
import { inserirProduto } from "./inserirProduto";
import { venda } from "./precosJ";
import { generateProductHash } from "./productHash";
import { prepararImagem } from "./vitrine";

export async function cadastrarFoto(f: Ficha, ncm: string, podeVerCusto: boolean, etiquetasPC?: number, filial = "1") {
  const qtd = Number(f.qtd);
  const referencia = f.model.trim().toUpperCase();
  if (!/^\d{8}$/.test(ncm)) throw Error("Confira os 8 dígitos do NCM.");
  if (!f.faixa || !referencia || !/^C\d{1,3}$/.test(f.classificacao) ||
      !Number.isInteger(qtd) || qtd < 1 || qtd > 99999 ||
      (f.tipo !== "Grau" && f.tipo !== "Solar")) throw Error("Confira os campos da ficha.");
  const category = f.tipo === "Grau" ? "Receituário" : "Solar";
  const corArmacao = semAro(f.formato) ? "" : f.aro;
  const campos = {
    referencia, classificacao: f.classificacao, categoriaIdade: "", genero: f.genero || "",
    estilo: f.formato || "", corArmacao, materialAro: f.material || "", materialHaste: "",
    lensSize: Number(f.lens_size) || 0, alturaLente: 0, bridgeSize: Number(f.bridge_size) || 0,
    templeSize: Number(f.temple_size) || 0, tipoLente: "", isAcessorio: false, subcategoriaAcessorio: "",
  };
  const imagem = await prepararImagem({...f, marca: "J", tipo: category, model: referencia}, true);
  const blob = await (await fetch(imagem.fotoDupla!)).blob();
  const bucket = supabase.storage.from("product-images");
  const path = crypto.randomUUID() + ".jpg";
  const {error} = await bucket.upload(path, blob, {contentType: "image/jpeg"});
  if (error) throw Error("Não foi possível enviar a foto dupla. Tente de novo.");
  try {
    const [produto] = await inserirProduto({
      referencia, model: referencia, classificacao: f.classificacao, category,
      retail_price: venda(f.faixa).retail_price, linha_venda: f.faixa,
      ...(podeVerCusto ? {custo: f.custo || 0} : {}),
      description: "", image_url: bucket.getPublicUrl(path).data.publicUrl,
      filial_id: filial, stock: qtd, is_acessorio: false, categoria_idade: "",
      genero: campos.genero, estilo: campos.estilo, formato_olho: semAro(f.formato) ? f.formatoOlho || null : null,
      cor_armacao: corArmacao, color: corArmacao, cor_haste: f.corHaste, material_aro: campos.materialAro,
      material_haste: "", lens_size: campos.lensSize, altura_lente: 0, bridge_size: campos.bridgeSize,
      temple_size: campos.templeSize, tipo_lente: "", polarizado: "", tipo_haste: "Comum",
      ponte_armacao: PONTE_PADRAO, hash_produto: generateProductHash(campos), ncm,
      personalizado: false, acrescimo_personalizado: 0, subcategoria_acessorio: "",
      categoria_acessorio: "", tipo_acessorio: "", variacao_acessorio: "", cor_acessorio: "",
      material_acessorio: "", tipo_venda: "",
    }, [filial], qtd, etiquetasPC);
    return produto;
  } catch (err) {
    // Só remova a foto em rejeição explícita do banco, nunca em perda da resposta.
    const code = String((err as {code?: string})?.code || "");
    if (/^(22|23|42|P0)\w{3}$/.test(code)) await bucket.remove([path]).catch(() => {});
    if (code === "23505") throw Error("Esta armação já existe nesta filial. Abra a ficha para ajustar a quantidade.");
    throw err;
  }
}
