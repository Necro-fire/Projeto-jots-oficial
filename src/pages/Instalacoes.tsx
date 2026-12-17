import { Download, FileText, FolderOpen, Printer, Usb, ChevronDown } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import pacote from "../../apoio/elgin/teresina/JOTS-Elgin-Filial-2-v3.zip?url";
import guia from "../../apoio/elgin/teresina/Guia-Elgin-Teresina.pdf?url";

const passos = [
  ["Prepare a Elgin no Windows", "Ligue a impressora e confira se o Windows já imprime nela. O pacote não inclui o driver. Em Impressoras e scanners, defina a Elgin L42 Pro como padrão."],
  ["Extraia e instale", "Clique com o botão direito no ZIP e escolha Extrair Tudo. Na pasta extraída, abra Instalar.cmd e pressione S. Confira os três avisos [OK] e abra JOTS Elgin 2 na área de trabalho."],
  ["Confira o tamanho da etiqueta", "Se a configuração aparecer, clique em Imprimir teste. Escolha a Elgin, papel de 95 × 12 mm, escala de 100%, sem margens nem cabeçalhos e uma cópia. Confira a etiqueta, feche a janela, aguarde 10 segundos e reabra o atalho."],
  ["Ative o computador com o cabo USB", "Faça login se necessário. Confira Teresina · Filial 2 e clique em Ativar e lembrar neste PC. Aguarde a mensagem “Aguardando o celular”."],
  ["Libere os três celulares", "Teste com uma etiqueta nova. Se sair sozinha, cada pessoa pode enviar da própria conta com acesso à Filial 2. Confiram modelo, cor e código ao separar as etiquetas."],
];

export default function Instalacoes(){
  const {isAdmin}=useAuth();
  if(!isAdmin) return <p className="p-6" role="alert">Instalações disponíveis apenas para administradores.</p>;
  return <div className="mx-auto max-w-3xl space-y-4 px-4 py-5 sm:px-6 sm:py-7">
    <header>
      <h1 className="text-2xl font-semibold tracking-tight">Instalações</h1>
      <p className="mt-1 text-sm text-muted-foreground">Arquivos para configurar os computadores das lojas.</p>
    </header>
    <section aria-labelledby="local-elgin" className="rounded-2xl border bg-card overflow-hidden">
      <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
        <FolderOpen className="size-5 text-primary" aria-hidden/>
        <h2 id="local-elgin" className="text-sm font-semibold">Teresina · Filial 2</h2>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-500/10 p-3 text-primary"><Printer className="size-6" aria-hidden/></div>
          <div><h3 className="font-semibold text-lg">Elgin L42 Pro</h3>
            <p className="text-sm text-muted-foreground">V3 · Windows · Google Chrome</p></div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="gap-2 bg-blue-600 text-white hover:bg-blue-700">
            <a href={pacote} download="JOTS-Elgin-Filial-2-v3.zip"><Download aria-hidden/>Baixar instalador</a>
          </Button>
          <Button asChild variant="outline" className="gap-2">
            <a href={guia} download="Guia-Elgin-Teresina.pdf"><FileText aria-hidden/>Baixar guia em PDF</a>
          </Button>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          <h3 className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
            <Usb aria-hidden className="size-4 shrink-0"/>Vai trocar o cabo de computador?
          </h3>
          <p className="mt-1 leading-relaxed">Interrompa os envios e espere a fila terminar. Clique em <strong>Pausar</strong> no PC antigo, feche a janela da Elgin e passe o cabo USB para o novo. Só o PC ligado à impressora deve receber pedidos.</p>
        </div>
        <h3 className="font-semibold">Primeira instalação</h3>
        <ol className="space-y-3">
          {passos.map(([titulo,texto],i)=><li key={titulo} className="flex items-start gap-3 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-blue-500/10 text-primary text-xs font-semibold" aria-hidden>{i+1}</span>
            <div><h4 className="font-semibold leading-6">{titulo}</h4>
              <p className="text-muted-foreground leading-relaxed">{texto}</p></div>
          </li>)}
        </ol>
        <details className="border-t pt-3 text-sm group">
          <summary className="flex cursor-pointer items-center justify-between font-semibold">Uso diário e solução de problemas<ChevronDown aria-hidden className="size-4 group-open:rotate-180"/></summary>
          <div className="mt-3 space-y-2 leading-relaxed text-muted-foreground">
            <p>Se a janela não abrir ao entrar no Windows, use o atalho JOTS Elgin 2. Mantenha o PC acordado, minimize a estação e abra o PDV no Chrome comum.</p>
            <p>Se faltar uma etiqueta, confira o papel e a fila antes de reenviar. Os pedidos anteriores à ativação ficam na fila manual. Não repita o cadastro.</p>
            <p>Na troca de volta, pause o PC atual antes de mover o cabo. No outro PC já instalado, reabra o atalho e ative a recepção. O arquivo LEIA-ME.txt do ZIP explica os erros e a remoção dos atalhos.</p>
          </div>
        </details>
      </div>
    </section>
  </div>;
}
