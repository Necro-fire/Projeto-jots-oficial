import { NavLink } from "react-router-dom";
import { House, Glasses, ShoppingBag, Boxes, ReceiptText } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const actions = [
  { to: "/", label: "Início", icon: House, module: "dashboard" },
  { to: "/produtos", label: "Produtos", icon: Glasses, module: "produtos" },
  { to: "/pdv", label: "PDV", icon: ShoppingBag, module: "pdv" },
  { to: "/estoque", label: "Estoque", icon: Boxes, module: "estoque" },
  { to: "/vendas", label: "Vendas", icon: ReceiptText, module: "vendas" },
];

export function MobileNav(){
  const { hasPermission } = useAuth();
  const visible = actions.filter(item => hasPermission(item.module, "view"));
  if (!visible.length) return null;
  return (
    <nav aria-label="Atalhos" className="mobile-nav flex shrink-0 border-t border-white/10 bg-zinc-950 md:hidden">
      {visible.map(({to,label,icon:Icon}) => (
        <NavLink to={to} end key={to}
          className={({isActive}) => "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2 font-medium " +
            (isActive ? "text-emerald-300 bg-emerald-400/10" : "text-zinc-300 active:bg-zinc-800")}>
          <Icon size={21} aria-hidden="true" strokeWidth={1.8}/>
          <span className="leading-tight">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
