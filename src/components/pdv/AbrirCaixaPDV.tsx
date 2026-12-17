import {useState} from "react";
import {LockKeyhole,Unlock} from "lucide-react";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {CurrencyInput} from "@/components/ui/currency-input";
import {Dialog,DialogContent,DialogDescription,DialogTitle,DialogFooter} from "@/components/ui/dialog";
import {abrirCaixa} from "@/hooks/useCaixa";

type Props={id:string;nome:string;permitido:boolean;atualizar:()=>Promise<unknown>};
export function AbrirCaixaPDV({id,nome,permitido,atualizar}:Props) {
  const [aberto,mostrar]=useState(false);
  const [valor,troco]=useState(0);
  const [ocupado,aguardar]=useState(false);
  async function confirmar(){
    if(!permitido||ocupado||!id||id==="all"||!Number.isFinite(valor)||valor<0)return;
    aguardar(true);
    try{
      await abrirCaixa(id,valor);
      toast.success("Caixa aberto em "+nome+". Sua sacola foi mantida.");
      mostrar(false);
    }catch(e){
      toast.error(e instanceof Error?e.message:"Confira o caixa antes de repetir.");
    }finally{
      await atualizar();
      aguardar(false);
    }
  }
  return <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-900 dark:text-amber-200">
    <div className="text-xs"><strong className="flex items-center gap-1.5 text-sm"><LockKeyhole size={15}/>Caixa fechado</strong>
      {permitido?nome:"Peça a abertura ao responsável pela filial."}
    </div>
    {permitido && <Dialog open={aberto} onOpenChange={o=>{if(!ocupado)mostrar(o)}}>
      <Button className="shrink-0 bg-amber-300 text-zinc-950 hover:bg-amber-200" size="sm"
        onClick={()=>{troco(0);mostrar(true)}}><Unlock/>Abrir caixa</Button>
      <DialogContent className="sm:max-w-sm">
        <DialogTitle>Abrir caixa</DialogTitle>
        <DialogDescription>{nome} · Você continuará nesta venda.</DialogDescription>
        <label className="text-sm font-medium">Troco inicial (R$)
          <CurrencyInput className="mt-2" value={valor} onValueChange={troco} disabled={ocupado}/>
        </label>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={ocupado} onClick={()=>mostrar(false)}>Voltar</Button>
          <Button disabled={ocupado} onClick={confirmar}>{ocupado?"Abrindo…":"Confirmar abertura"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </div>;
}
