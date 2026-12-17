import { useTelaMovel } from "@/hooks/useTelaMovel";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Suspense } from "react";
import { useFilial } from "@/contexts/FilialContext";
import { Outlet } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { MobileNav } from "./MobileNav";
import { useLocation } from "react-router-dom";
import { BellNotifications } from "@/components/BellNotifications";

function PageFallback() {
  return (
    <div className="flex items-center justify-center py-24 text-muted-foreground" role="status" aria-label="Carregando">
      <Loader2 className="h-6 w-6 animate-spin" />
    </div>
  );
}

export function AppLayout({ treino = false }:{ treino?: boolean } = {}) {
  const tela = useTelaMovel();
  const { pathname } = useLocation();
  const { filialLabel } = useFilial();
  return (
    <SidebarProvider className="max-md:min-h-0">
      <div ref={tela} className="jots-shell md:min-h-screen flex w-full min-w-0">
        <AppSidebar treino={treino} />
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <header className="h-12 flex items-center justify-between border-b px-4 shrink-0">
            <SidebarTrigger className="h-11 w-11 md:h-7 md:w-7" aria-label="Abrir menu" />
            <span className="flex gap-2 items-center text-sm font-semibold">{treino && pathname === "/relatorios" ? "JOTS · Relatórios" : filialLabel}</span>
            {treino ? <span className="text-xs text-emerald-300">Teste</span> : <BellNotifications />}
          </header>
          <main key={pathname} className="flex-1 min-h-0 overflow-auto">
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </main>
          {(!treino || !["/mala","/vendedores-externos"].includes(pathname)) && <MobileNav />}
        </div>
      </div>
    </SidebarProvider>
  );
}
