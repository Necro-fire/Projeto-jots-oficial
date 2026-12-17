import {it,afterEach,vi,expect} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {ProtectedRoute} from '@/components/ProtectedRoute';
const conta=vi.hoisted(()=>({isAdmin:false,hasPermission:vi.fn(),user:{id:"teste"}}));
vi.mock('@/contexts/AuthContext',()=>({useAuth:()=>conta}));
vi.mock('@/components/EquipeMatriz',()=>({default:()=><div>Equipe v8</div>}));
afterEach(()=>{cleanup();vi.unstubAllEnvs();vi.clearAllMocks();conta.isAdmin=false});
function abrir(){
  vi.stubEnv('VITE_JOTS_PILOTO','matriz-adm');
  vi.stubEnv('VITE_JOTS_EQUIPE','1');
  render(<ProtectedRoute><div>Loja antiga</div></ProtectedRoute>);
}
it('mantém o painel do administrador',()=>{
 conta.isAdmin=true;conta.hasPermission.mockReturnValue(true);
 abrir();expect(screen.getByText('Loja antiga')).toBeTruthy();
});
it('cadastro exclusivo entra direto na ficha',async()=>{
 conta.hasPermission.mockImplementation((m,a)=>m==='cadastro_matriz'&&a==='foto');
 abrir();expect(await screen.findByText('Equipe v8')).toBeTruthy();
 expect(screen.queryByText('Loja antiga')).toBeNull();
});
it('funcionário normal continua com o fluxo anterior',()=>{
 conta.hasPermission.mockReturnValue(false);abrir();expect(screen.getByText('Loja antiga')).toBeTruthy();
});
