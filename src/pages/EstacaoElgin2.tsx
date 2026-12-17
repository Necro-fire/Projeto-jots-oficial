import { Printer } from "lucide-react";
import { RecepcaoElgin2 } from "@/components/EtiquetasMatriz";
import { useAuth } from "@/contexts/AuthContext";
import { useFilial } from "@/contexts/FilialContext";
import { apenasMatriz, habilitarPiloto } from "@/lib/piloto";

export default function EstacaoElgin2(){
  const {user, profile, loading, loadError, isAdmin, hasPermission, signOut}=useAuth();
  const {filiais}=useFilial();
  const permitido=!apenasMatriz && filiais.some(f=>f.id==="2") &&
    habilitarPiloto(import.meta.env.VITE_JOTS_PILOTO,isAdmin,user?.id,profile?.id,!!loading||!!loadError) &&
    hasPermission("produtos","view") && hasPermission("produtos","create");
  return <main className="min-h-screen bg-zinc-950 text-white p-5 grid place-items-center dark">
    <section className="w-full max-w-md space-y-5">
      <header className="flex items-center gap-3">
        <Printer className="h-8 w-8 text-emerald-400" aria-hidden/>
        <div><p className="text-sm text-emerald-300">JOTS · Teresina · Filial 2</p>
          <h1 className="font-semibold text-2xl">Etiquetas da Elgin</h1></div>
      </header>
      {permitido && user ? <>
        <div className="rounded-2xl border border-zinc-700 bg-zinc-900 p-3 pt-6">
          <RecepcaoElgin2 conta={user.id}/>
        </div>
        <p className="text-sm text-zinc-300">Use somente a janela aberta pelo atalho JOTS Elgin 2 no PC da impressora. Ao ativar, esta conta voltará a receber quando abrir a estação neste perfil. Pausar desliga essa preferência.</p>
        <p className="text-sm text-zinc-400">Você pode minimizar esta janela e usar o JOTS no Chrome normalmente. Deixe a recepção desligada nas demais abas.</p>
      </> : <p role="alert">Recepção indisponível. Confira a permissão de cadastro e a liberação da Filial 2 com o administrador.</p>}
      <button className="text-sm underline py-2" onClick={()=>void signOut()}>Sair da conta</button>
    </section>
  </main>;
}
