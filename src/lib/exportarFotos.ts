import { paraJpeg } from "./catalogoPdf";

// Não abre o WhatsApp enquanto as fotos ainda estão sendo preparadas.
// O segundo toque permite ao Safari compartilhar com uma ação direta do usuário.
export async function prepararFotos(urls:string[], progresso:(n:number)=>void) {
  const arquivos: File[]=[];
  for (let i=0;i<urls.length;i+=3) {
    const grupo = await Promise.all(urls.slice(i,i+3).map(async (url,j)=>{
      const resposta=await fetch(url);
      if (!resposta.ok) throw Error("Falha ao baixar foto");
      let foto=await resposta.blob();
      if(foto.type!=="image/png") foto=await paraJpeg(foto);
      const ext=foto.type==="image/png"?"png":"jpg";
      return new File([foto],"JOTS-"+String(i+j+1).padStart(3,"0")+"."+ext,{type:foto.type});
    }));
    arquivos.push(...grupo);
    progresso(arquivos.length);
  }
  return arquivos;
}

export async function baixarFotos(arquivos:File[]) {
  const {saveAs}=await import("file-saver");
  if (arquivos.length===1) {saveAs(arquivos[0],arquivos[0].name);return}
  const {default:JSZip}=await import("jszip");
  const zip=new JSZip();
  for(const f of arquivos)zip.file(f.name,f);
  saveAs(await zip.generateAsync({type:"blob"}),"JOTS-fotos-selecionadas.zip");
}
