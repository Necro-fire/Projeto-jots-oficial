import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { render,cleanup } from './dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { waitFor } from './renderHook';
const estado=vi.hoisted(()=>({admin:false,externo:false,carregando:false,perfil:'x',negado:false}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>({
 user:{id:'x'},profile:estado.perfil?{id:estado.perfil,nome:'Vendedor fictício'}:null,
 loading:estado.carregando,loadError:null,isAdmin:estado.admin,
 hasPermission:(m:string,a:string)=>estado.admin || (m==='vendedor_externo'&&a==='acessar'&&estado.externo),
 signOut:vi.fn(),refreshPermissions:vi.fn()
})}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{
 auth:{getSession:async()=>({data:{session:{user:{id:'x'}}}})},
 rpc:async()=>estado.negado?{error:{code:'42501'}}:{data:[]}
}}));
function abrir(){render(<MemoryRouter><ProtectedRoute><div>Fluxo original</div></ProtectedRoute></MemoryRouter>)}
beforeEach(()=>{Object.assign(estado,{admin:false,externo:false,carregando:false,perfil:'x',negado:false})});
afterEach(cleanup);
it('mantém a loja sem a permissão',()=>{abrir();expect(document.body.textContent).toBe('Fluxo original')});
it('mantém administrador no fluxo original',()=>{estado.admin=true;abrir();expect(document.body.textContent).toBe('Fluxo original')});
it('não abre a loja nem a tela de outro CPF ao carregar',()=>{estado.perfil='outro';estado.externo=true;abrir();expect(document.body.textContent).toBe('');expect(document.querySelector('iframe')).toBeNull()});
it('entra direto nas vendas externas com a permissão',async()=>{
 estado.externo=true;abrir();
 await waitFor(()=>expect(document.querySelector('iframe')?.getAttribute('src')).toBe('/vendedor-externo/index.html'));
 expect(document.body.textContent).not.toContain('Fluxo original');expect(window.jotsExterno?.id).toBe('x')
});
it('bloqueia ao perder autorização no servidor',async()=>{
 estado.externo=true;estado.negado=true;abrir();await waitFor(()=>expect(document.body.textContent).toContain('Não foi possível'));
 expect(document.querySelector('iframe')).toBeNull()
});
