import { describe, expect, it, vi } from "vitest";
import { filtrarCorrespondenciaExata, normalizarChaveArmacao, padraoIlike } from "@/lib/armacaoExistente";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("armacaoExistente", () => {
  it("ignora maiúsculas e espaços nas pontas", () => {
    expect(normalizarChaveArmacao("  ISA2387 ")).toBe("isa2387");
    expect(normalizarChaveArmacao(null)).toBe("");
  });

  it("trata curingas como texto no padrão do ilike", () => {
    expect(padraoIlike("A_1%")).toBe("A\\_1\\%");
    expect(padraoIlike("A\\B")).toBe("A\\\\B");
    expect(padraoIlike("AB*")).toBe("AB_");
  });

  it("só aceita código e classificação exatos", () => {
    const linhas = [
      { referencia: "ISA2387", classificacao: "C1" },
      { referencia: "ISA23870", classificacao: "C1" },
      { referencia: "ISA238", classificacao: "C1" },
      { referencia: "ISA2387", classificacao: "C10" },
      { referencia: "isa2387", classificacao: "c1 " },
    ];
    expect(filtrarCorrespondenciaExata(linhas, " isa2387", "C1")).toEqual([linhas[0], linhas[4]]);
  });
});
