import {expect,it} from "vitest";
import {habilitarPiloto,nomeFilialPiloto} from "@/lib/piloto";
it("ativa apenas com a chave, administrador autenticado e perfil correspondente, em qualquer filial",()=>{
  const flag="matriz-adm";
  expect(habilitarPiloto(flag,true,"a","a",false)).toBe(true);
  expect(habilitarPiloto(undefined,true,"a","a",false)).toBe(false);
  expect(habilitarPiloto(flag,false,"a","a",false)).toBe(false);
  expect(habilitarPiloto(flag,true,"a","b",false)).toBe(false);
  expect(habilitarPiloto(flag,true,"a","a",true)).toBe(false);
  expect(habilitarPiloto(flag,true,undefined,undefined,false)).toBe(false);
});
it("nomeia a matriz e as demais filiais",()=>{
  expect(nomeFilialPiloto("1")).toBe("Filial 1 · Matriz");
  expect(nomeFilialPiloto("3")).toBe("Filial 3");
});
