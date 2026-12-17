import { useCallback, useState } from "react";
import { useFilial, type FilialId } from "@/contexts/FilialContext";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface FilialSelectorProps {
  onBeforeChange?: (newFilial: FilialId) => boolean;
  hideAll?: boolean;
  nomesMoveis?: Partial<Record<FilialId, string>>;
}

/** Dados da empresa vinculada à filial, usados só na dica ao passar o mouse. */
interface FilialInfo {
  nomeFantasia: string;
  local: string;
  endereco: string;
}

type EmpresaRow = {
  filial_id: string | null;
  nome_fantasia: string | null;
  cidade: string | null;
  estado: string | null;
  endereco: string | null;
  numero: string | null;
  bairro: string | null;
  ativa: boolean | null;
};

const clean = (v?: string | null) => (v ?? "").trim();

/** Monta as informações exibidas por filial; campos vazios ficam de fora e empresas inativas só entram sem concorrente ativa. */
function buildFilialInfo(rows: EmpresaRow[]): Record<string, FilialInfo> {
  const result: Record<string, FilialInfo> = {};
  const ordered = [...rows].sort((a, b) => Number(!!b.ativa) - Number(!!a.ativa));
  for (const r of ordered) {
    const id = clean(r.filial_id);
    if (!id || result[id]) continue;
    const rua = [clean(r.endereco), clean(r.numero)].filter(Boolean).join(", ");
    result[id] = {
      nomeFantasia: clean(r.nome_fantasia),
      local: [clean(r.cidade), clean(r.estado)].filter(Boolean).join("/"),
      endereco: [rua, clean(r.bairro)].filter(Boolean).join(" - "),
    };
  }
  return result;
}

// Carregado uma única vez, na primeira vez que o mouse passa pelo seletor (a leitura de empresas é liberada a todo usuário logado).
let infoCache: Record<string, FilialInfo> | null = null;
let infoPromise: Promise<Record<string, FilialInfo>> | null = null;

function loadFilialInfo(): Promise<Record<string, FilialInfo>> {
  if (infoCache) return Promise.resolve(infoCache);
  if (!infoPromise) {
    infoPromise = (async () => {
      const { data, error } = await (supabase as any)
        .from("empresas")
        .select("filial_id, nome_fantasia, cidade, estado, endereco, numero, bairro, ativa");
      if (error) {
        infoPromise = null; // tenta de novo na próxima vez
        return {};
      }
      infoCache = buildFilialInfo((data ?? []) as EmpresaRow[]);
      return infoCache;
    })();
  }
  return infoPromise;
}

export function FilialSelector({ onBeforeChange, hideAll, nomesMoveis }: FilialSelectorProps = {}) {
  const { selectedFilial, setSelectedFilial, filiais, isFilialRestricted } = useFilial();
  const [info, setInfo] = useState<Record<string, FilialInfo>>(infoCache ?? {});

  const ensureInfo = useCallback(() => {
    if (infoCache) { setInfo(infoCache); return; }
    loadFilialInfo().then(setInfo);
  }, []);

  // If restricted to a single filial, show only that one (no "Todas" option)
  const options: { id: FilialId; label: string }[] = isFilialRestricted
    ? filiais.map(f => ({ id: f.id, label: f.name }))
    : [
        ...filiais.map(f => ({ id: f.id, label: f.name })),
        ...(hideAll ? [] : [{ id: "all" as FilialId, label: "Todas" }]),
      ];

  const handleClick = (id: FilialId) => {
    if (isFilialRestricted) return; // Cannot change
    if (id === selectedFilial) return;
    if (onBeforeChange && !onBeforeChange(id)) return;
    setSelectedFilial(id);
  };

  if (filiais.length === 0) return null;

  return (
    <div className={cn("px-4 pt-4 pb-0", nomesMoveis && "jr-seletor")} onMouseEnter={ensureInfo}>
      <div className={cn(
        "grid bg-secondary/50 rounded-lg p-0.5 w-full",
      )} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(opt => {
          const isAll = opt.id === "all";
          const isCurrent = selectedFilial === opt.id;
          const detail = isAll ? undefined : info[opt.id];
          return (
            <Tooltip key={opt.id}>
              {/* span: botão desabilitado (usuário restrito) não dispara eventos de mouse */}
              <TooltipTrigger asChild>
                <span className="flex min-w-0">
                  <button
                    onClick={() => handleClick(opt.id)}
                    disabled={isFilialRestricted}
                    className={cn(
                      "w-full py-2 rounded-md text-caption font-medium transition-all text-center truncate px-2",
                      isCurrent
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary",
                      isFilialRestricted && "cursor-default"
                    )}
                  >
                    {nomesMoveis?.[opt.id] ? <>
                      <span className="md:hidden">{nomesMoveis[opt.id]}</span>
                      <span className="hidden md:inline">{opt.label}</span>
                    </> : opt.label}
                  </button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-64 space-y-0.5 text-xs">
                <p className="font-semibold">{isAll ? "Todas as filiais" : opt.label}</p>
                <p className="text-muted-foreground">
                  {isAll
                    ? (isCurrent ? "Você está vendo os dados de todas as filiais" : "Clique para ver todas as filiais")
                    : isFilialRestricted
                      ? "Você está operando nesta filial"
                      : isCurrent
                        ? "Você está operando nesta filial"
                        : "Clique para operar nesta filial"}
                </p>
                {detail?.nomeFantasia && <p>{detail.nomeFantasia}</p>}
                {detail?.local && <p>{detail.local}</p>}
                {detail?.endereco && <p>{detail.endereco}</p>}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}
