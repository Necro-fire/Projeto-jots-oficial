import {afterEach,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,within,act} from "@testing-library/react";
import Cadastro from "@/Cadastro";
import {vazio} from "@/lib/cadastroFoto";
vi.mock("@/lib/cadastroFoto",async base=>({
  ...(await base<typeof import("@/lib/cadastroFoto")>()),
  fotoLocal:async(f:File)=>f.name, lerFoto:async()=>"BR7760 52□18-140 C4"
}));
afterEach(()=>{cleanup();vi.unstubAllGlobals()});
const mudar=(nome:string,value:string)=>fireEvent.change(screen.getByLabelText(nome),{target:{value}});
const p={...vazio,model:'BR-7760',classificacao:'C4',qtd:"2",id:"p1",haste:"",frente:"",texto:"",aro:"",corHaste:""};
const haste=()=>{
  vi.stubGlobal("Image",class{async decode(){}});
  fireEvent.change(screen.getByLabelText("Foto da haste"),{target:{files:[new File(["a"],"haste.jpg")]}});
};
it("só a haste abre o alerta na matriz e permite abrir a ficha sem emitir etiqueta",async()=>{
 const cadastrar=vi.fn(), abrirExistente=vi.fn();
 render(<Cadastro integracao={{produtos:[p],cadastrar,abrirExistente}}/>);
 haste();
 const modal=await screen.findByRole("alertdialog");
 expect(modal.textContent).toContain("BR7760 · C4");
 fireEvent.click(within(modal).getByText("Alterar quantidade"));
 expect(abrirExistente).toHaveBeenCalledWith("p1");
 expect(cadastrar).not.toHaveBeenCalled();
});
it("consulta a equipe por foto e mantém ajustes de saldo fora do perfil",async()=>{
 const consultar=vi.fn(async()=>true),proxima=vi.fn(),abrirExistente=vi.fn();
 render(<Cadastro integracao={{produtos:[],consultar,proxima,abrirExistente,cadastrar:vi.fn()}}/>);
 haste();
 const modal=await screen.findByRole("alertdialog");
 expect(consultar).toHaveBeenCalledWith("BR7760","C4");
 expect(within(modal).queryByText("Alterar quantidade")).toBeNull();
 fireEvent.click(within(modal).getByText("Próxima armação"));
 expect(proxima).toHaveBeenCalledOnce();
 expect(abrirExistente).not.toHaveBeenCalled();
});
it("corrigir o C para outra cor mantém a foto e libera o preenchimento",async()=>{
 render(<Cadastro integracao={{produtos:[p],cadastrar:vi.fn(),abrirExistente:vi.fn()}}/>);
 haste();
 fireEvent.click(within(await screen.findByRole("alertdialog")).getByText("Corrigir leitura"));
 mudar("Código C","C42");
 expect(screen.queryByText(/Produto já cadastrado/)).toBeNull();
 expect(screen.getByAltText("haste")).toBeTruthy();
 expect(screen.getByDisplayValue("BR7760")).toBeTruthy();
});
it("ignora retorno de uma consulta de cor anterior",async()=>{
 let devolver!:(v:boolean)=>void;
 const consultar=vi.fn(()=>new Promise<boolean>(res=>{devolver=res}));
 render(<Cadastro integracao={{produtos:[],consultar,cadastrar:vi.fn(),abrirExistente:vi.fn()}}/>);
 haste();
 await screen.findByDisplayValue("BR7760");
 await act(async()=>{await new Promise(r=>setTimeout(r,60))});
 expect(consultar).toHaveBeenCalledOnce();
 mudar("Código C","C5");
 await act(async()=>devolver(true));
 expect(screen.queryByText(/Produto já cadastrado/)).toBeNull();
});
it("uma ficha que chega de outro celular dispara o alerta sem novo toque",async()=>{
 const base={cadastrar:vi.fn(),abrirExistente:vi.fn()};
 const view=render(<Cadastro integracao={{...base,produtos:[]}}/>);
 haste();
 await screen.findByDisplayValue("BR7760");
 expect(screen.queryByRole("alertdialog")).toBeNull();
 view.rerender(<Cadastro integracao={{...base,produtos:[p]}}/>);
 expect(await screen.findByRole("alertdialog")).toBeTruthy();
});
it("se outro aparelho salvou após a leitura, exibe conflito e bloqueia novo envio",async()=>{
 const cadastrar=vi.fn(async()=>{throw Object.assign(new Error("Conflito ao cadastrar"),{code:"23505"})});
 const atualizar=vi.fn(async()=>{});
 render(<Cadastro integracao={{produtos:[],cadastrar,atualizar,abrirExistente:vi.fn()}}/>);
 haste();
 await screen.findByDisplayValue("BR7760");
 for(const lado of ["frente","lateral"]){
   fireEvent.change(screen.getByLabelText("Foto da "+lado),{target:{files:[new File(["x"],lado+".jpg")]}});
   await screen.findByAltText(lado);
 }
 fireEvent.click(screen.getByRole("button",{name:"Basic"}));
 fireEvent.click(screen.getByRole("button",{name:"Receituário"}));
 mudar("Material","TR90");mudar("Cor do aro","Bege");mudar("Cor da haste","Bege");
 fireEvent.change(screen.getByLabelText(/Quantidade/),{target:{value:"1"}});
 fireEvent.click(screen.getByRole("checkbox"));
 const botao=screen.getByRole("button",{name:"Cadastrar na matriz sem imprimir"}) as HTMLButtonElement;
 fireEvent.click(botao);
 expect(await screen.findByRole("alertdialog")).toBeTruthy();
 expect(atualizar).toHaveBeenCalledOnce();
 expect(botao.disabled).toBe(true);
 expect(cadastrar).toHaveBeenCalledOnce();
});
