import {afterEach,expect,it,vi} from "vitest";
afterEach(()=>{vi.unstubAllEnvs();vi.resetModules()});
it("omite o parâmetro de filial na matriz e recusa outra loja com o SQL piloto",async()=>{
 vi.stubEnv("VITE_JOTS_RPC_MATRIZ","1");
 const {filialRpc}=await import("../lib/piloto");
 expect(filialRpc("1")).toEqual({});
 expect(()=>filialRpc("2")).toThrow(/matriz/);
});
it("envia a filial para a instalação multifilial",async()=>{
 vi.stubEnv("VITE_JOTS_RPC_MATRIZ","0");
 const {filialRpc}=await import("../lib/piloto");
 expect(filialRpc("2")).toEqual({_filial:"2"});
});
