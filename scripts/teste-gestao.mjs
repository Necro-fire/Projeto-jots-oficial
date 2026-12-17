import {JSDOM} from 'jsdom'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const web=new URL('../public/vendedor-externo/',import.meta.url)
const html=fs.readFileSync(new URL('gestao.html',web),'utf8')
const {window}=new JSDOM(html,{url:'https://localhost/vendedor-externo/gestao.html'})
Object.assign(globalThis,{window,document:window.document,MutationObserver:window.MutationObserver,location:window.location})
const agora=new Date().toISOString()
const equipe=[{id:'a',nome:'Vendedor A'},{id:'b',nome:'Vendedor B'}]
const venda={chave:'abc',classe:'venda',criado:agora,dados:{qty:6,total:27900,armacoes:6,payment:'Pix',client:'Ótica A',detalhes:[{n:3,unitario:3800,nome:'Basic'},{n:3,unitario:5500,nome:'Premium'}]}}
const eventos=[{...venda,titular:'a'},{...venda,titular:'b',dados:{...venda.dados,client:'Ótica B'}},{titular:'a',chave:'v1',classe:'visita',criado:agora,dados:{nome:'Ótica C',status:'pendente'}},{titular:'a',chave:'c1',classe:'cliente',criado:agora,dados:{nome:'Ótica D'}}]
globalThis.parent={jotsGestaoExterna:async()=>({equipe,eventos})}
globalThis.setInterval=()=>0
globalThis.fetch=async()=>new Response('{}')
await import(new URL('gestao.js',web))
const el=s=>document.querySelector(s)
const texto=s=>el(s)?.textContent
assert.match(texto('.valor'),/558,00/)
assert.equal(el('#treino').hidden,true)
assert.equal(document.querySelectorAll('details.evento').length,2)
el('.time').click()
assert.match(texto('.valor'),/279,00/)
assert.equal(document.querySelectorAll('details.evento').length,1)
el('details.evento summary').click()
assert(el('details.evento').open)
assert.match(texto('.itens'),/Premium/)
el('[data-aba="visitas"]').click()
assert.match(texto('.evento'),/Ótica C/)
el('[data-aba="clientes"]').click()
assert.match(texto('.evento'),/Ótica D/)
el('.time').click()
assert.equal(el('#vendedor').value,'')
el('#mes').value='2024-02';el('#mes').dispatchEvent(new window.Event('change'))
await Promise.resolve()
assert.equal(el('#dia').value,'2024-02-29')
el('[data-acao="antes"]').click()
assert.equal(el('#dia').value,'2024-02-22')
el('[data-dia="2024-02-20"]').click()
assert.equal(el('#dia').value,'2024-02-20')
el('[data-historico="2024-02-12"]').click();assert.equal(el("#dia").value,"2024-02-12")
assert.match(texto('.valor'),/0,00/)
console.log('OK · filtros, resumo, mês, série diária, itens, visitas e clientes')
window.close()
