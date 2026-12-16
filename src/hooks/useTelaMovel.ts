import { useLayoutEffect, useRef } from "react";

// O iOS pode deslocar a página inteira para mostrar o campo acima do teclado.
// Mantenha cabeçalho, área de rolagem e abas dentro do retângulo visível.
export function ajustarTela(el:HTMLElement) {
  const v = window.visualViewport;
  const limpar = () => {
    el.style.removeProperty("--altura-visivel");
    el.style.removeProperty("--topo-visivel");
    delete el.dataset.teclado;
  };
  if (!window.matchMedia("(max-width: 767px)").matches || (v && v.scale > 1.01)) {
    limpar();
    return;
  }
  const altura = v?.height || window.innerHeight;
  const teclado = window.innerHeight - altura > 120;
  el.style.setProperty("--altura-visivel", altura+"px");
  el.style.setProperty("--topo-visivel", (teclado ? Math.max(0,v?.offsetTop || 0) : 0)+"px");
  if (teclado) el.dataset.teclado = "aberto";
  else {
    delete el.dataset.teclado;
    // Corrige o deslocamento residual sem perder a posição na ficha.
    if (window.scrollY > 0) window.scrollTo(0,0);
  }
}

export function useTelaMovel() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el = ref.current;
    if (!el) return;
    const v = window.visualViewport;
    let frame = 0, depois = 0;
    const atualizar = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(()=>ajustarTela(el));
    };
    const aoFechar = () => {
      atualizar();
      clearTimeout(depois);
      depois = window.setTimeout(atualizar,350);
    };
    ajustarTela(el);
    v?.addEventListener("resize",atualizar);
    v?.addEventListener("scroll",atualizar);
    window.addEventListener("resize",atualizar);
    window.addEventListener("pageshow",atualizar);
    document.addEventListener("focusout",aoFechar);
    return ()=>{
      v?.removeEventListener("resize",atualizar);
      v?.removeEventListener("scroll",atualizar);
      window.removeEventListener("resize",atualizar);
      window.removeEventListener("pageshow",atualizar);
      document.removeEventListener("focusout",aoFechar);
      clearTimeout(depois);
      cancelAnimationFrame(frame);
    };
  },[]);
  return ref;
}
