import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

import { lazy, Suspense } from "react";
const VendedorExterno = lazy(() => import("./VendedorExterno"));
const EquipeMatriz = lazy(() => import("./EquipeMatriz"));

interface ProtectedRouteProps {
  children: React.ReactNode;
  module?: string;
  action?: string;
}

export function ProtectedRoute({ children, module, action }: ProtectedRouteProps) {
  const { user, profile, loading, loadError, refreshPermissions, hasPermission, isAdmin, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    const elgin2 = window.location.pathname === "/produtos" && window.location.search === "?estacao=elgin2";
    return <Navigate to={elgin2 ? "/login?estacao=elgin2" : "/login"} replace />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-center px-4">
        <p className="text-lg font-medium">Não foi possível carregar suas permissões</p>
        <p className="text-sm text-muted-foreground max-w-md">{loadError}</p>
        <Button onClick={() => refreshPermissions()}>Tentar novamente</Button>
      </div>
    );
  }

  // Aguarde o perfil do CPF autenticado antes de montar o layout da loja.
  if (profile === null || (profile && profile.id !== user.id)) {
    return <div className="flex items-center justify-center min-h-screen"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }
  if (!isAdmin && hasPermission('vendedor_externo', 'acessar')) {
    return <Suspense fallback={<p>Abrindo vendas externas…</p>}><VendedorExterno key={user.id} /></Suspense>;
  }

  if (!isAdmin && hasPermission('cadastro_matriz', 'foto')) {
    if (import.meta.env.VITE_JOTS_PILOTO !== 'matriz-adm' || import.meta.env.VITE_JOTS_EQUIPE !== '1') {
      return <div className="p-5">Cadastro da equipe pausado. Consulte a administração. <button className="underline p-3" onClick={()=>void signOut()}>Sair</button></div>;
    }
    return <Suspense fallback={<p>Abrindo cadastro…</p>}><EquipeMatriz key={user.id} /></Suspense>;
  }

  if (module && action && !hasPermission(module, action)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-muted-foreground">
        <p className="text-lg font-medium">Acesso negado</p>
        <p className="text-sm mt-1">Você não possui permissão para acessar esta página.</p>
      </div>
    );
  }

  return <>{children}</>;
}
