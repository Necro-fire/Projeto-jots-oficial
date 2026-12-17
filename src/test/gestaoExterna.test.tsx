import {afterEach, it, expect, vi} from 'vitest';
import {render, cleanup} from './dom';
import {waitFor} from './renderHook';
import VendedoresExternos from '../pages/VendedoresExternos';
const dados=vi.hoisted(()=>({admin:false,id:"adm-1",rpc:vi.fn(async()=>({data:{equipe:[],eventos:[]},error:null}))}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({isAdmin:dados.admin,user:{id:"adm-1"}})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:async()=>({data:{session:{user:{id:dados.id}}}})},rpc:dados.rpc}}));
afterEach(()=>{cleanup();dados.admin=false;dados.id="adm-1";dados.rpc.mockClear()});
it("bloqueia o endereço para quem não é administrador",()=>{
 render(<VendedoresExternos/>);
 expect(document.querySelector("iframe")).toBeNull();expect(window.jotsGestaoExterna).toBeUndefined()
});
it("abre a visão do mês para a administração",async()=>{
 dados.admin=true; render(<VendedoresExternos/>);
 await waitFor(()=>expect(document.querySelector("iframe")?.src).toContain("/vendedor-externo/gestao.html"));
 await window.jotsGestaoExterna!("2026-12-01");
 expect(dados.rpc).toHaveBeenCalledWith('desempenho_vendedores_externos',{mes:'2026-12-01'});
});
it("encerra o acesso ao trocar a conta",async()=>{
 dados.admin=true; render(<VendedoresExternos/>); dados.id="outra";
 await expect(window.jotsGestaoExterna!("2026-12-01")).rejects.toThrow();
 expect(dados.rpc).not.toHaveBeenCalled();
});
