import {consultarIA, ensinarIA} from "@/lib/iaJotsRemota";
import {toast} from "sonner";
import {useEffect,useState} from "react";
import {supabase} from "@/integrations/supabase/client";
import {useAuth} from "@/contexts/AuthContext";
import {cadastrarFoto} from "@/lib/cadastrarFoto";
import Cadastro from "@/Cadastro";

async function consulta(model:string,cor:string){
  const {data,error}=await (supabase as any).rpc("jots_foto_v8",{_acao:"consultar",_dados:{referencia:model,classificacao:cor}});
  if(error || typeof data!=="boolean")throw Error("Consulta indisponível");
  return data;
}

export default function EquipeMatriz(){
  const {profile,signOut}=useAuth();
  const [pronto,ativar]=useState(false), [aviso,dizer]=useState("Conferindo acesso…");
  const [rodada,reiniciar]=useState(0);
  const [recibo,mostrar]=useState("");
  useEffect(()=>{
    let vivo=true;
    async function iniciar(){
      try{
        const {data,error}=await (supabase as any).rpc("jots_foto_v8",{_acao:"acesso"});
        if(error||data!==true)throw Error();
        if(vivo)ativar(true);
      }catch{ if(vivo)dizer("Cadastro indisponível. Confira a conexão e peça à administração para verificar o cargo e a filial 1."); }
    }
    void iniciar();
    return ()=>{vivo=false};
  },[]);
  return <main className="min-h-screen bg-zinc-950 text-white px-4 pt-5 pb-20">
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div><p className="text-blue-300">Matriz · São Luís</p><h1 className="font-bold text-xl">Cadastro por foto</h1>{profile?.nome}</div>
        <button className="min-h-12 underline px-2" onClick={()=>{if(recibo||confirm("Sair do cadastro? As fotos ainda não enviadas serão perdidas."))void signOut()}}>Sair</button>
      </header>
      {!pronto?<p role="status">{aviso}</p>:recibo?
        <section role="status" className="p-5 rounded-2xl bg-blue-950 space-y-4">
          <h2 className="text-lg font-bold">Cadastro salvo</h2>
          <p className="whitespace-pre-line">{recibo}</p>
          <button className="bg-blue-600 text-white rounded-xl py-4 w-full font-semibold" onClick={()=>mostrar("")}>Cadastrar próxima armação</button>
        </section>:
        <Cadastro key={rodada} integracao={{ia:consultarIA,filial:"1",proxima:()=>{reiniciar(v=>v+1);window.scrollTo(0,0)},produtos:[],celular:true,podeVerCusto:false,consultar:consulta,
          abrirExistente:()=>{}, cadastrar:async(f,ncm,pedido,treino)=>{
            const p=await cadastrarFoto(f,ncm,false,pedido?.quantidade,true);
            if(treino)void ensinarIA("1",p.id,treino).catch(()=>toast.warning("Cadastro salvo. Exemplo da IA sem confirmação. Não repita o cadastro."));
            mostrar(f.model+" · "+f.classificacao+" · "+p.barcode+"\n"+f.qtd+" un. no estoque\n"+
              (pedido?"Pedido #"+p.pedido+" · "+pedido.quantidade+" etiqueta(s) na fila. Confira o código na Elgin.":"Salvo sem imprimir."));
            window.scrollTo(0,0);
          }
        }}/>
      }
    </div>
  </main>
}
