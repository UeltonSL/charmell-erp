import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, Check, ClipboardList, Plus, RefreshCw, Search, ShoppingBag, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Partner = { id:string; partner_type:'consignment'|'direct_sale'|'both'; name:string; trade_name:string|null; is_active:boolean }
type Product = { id:string; code:string; name:string; sale_price:number; unit?:{code:string}|null }
type Location = { id:string; name:string; location_type:string }
type Balance = { product_id:string; stock_location_id:string; quantity_on_hand:number; expiration_date:string|null }
type Line = { product_id:string; quantity:string; unit_price:string }
type DirectSale = { id:string; sale_number:string; partner_name:string; subtotal:number; discount_amount:number; total_amount:number; due_date:string; status:string; notes:string|null; created_at:string }
type Item = { direct_sale_id:string; quantity:number; unit_price:number; line_total:number; product?:{name:string;unit?:{code:string}|null} }
type Entry = { id:string; origin_id:string; amount:number; is_cancelled:boolean }
type Payment = { financial_entry_id:string; amount:number; paid_at:string; payment_method:string }
const money=(v:number)=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const dateLabel=(v:string)=>new Date(v+'T12:00:00').toLocaleDateString('pt-BR')
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
const methods=[{value:'cash',label:'Dinheiro'},{value:'pix',label:'Pix'},{value:'debit_card',label:'Cartão de débito'},{value:'credit_card',label:'Cartão de crédito'},{value:'bank_transfer',label:'Transferência'},{value:'other',label:'Outro'}]
const emptyLine=():Line=>({product_id:'',quantity:'1',unit_price:'0'})

export default function DirectSalesModule(){
 const [partners,setPartners]=useState<Partner[]>([])
 const [products,setProducts]=useState<Product[]>([])
 const [locations,setLocations]=useState<Location[]>([])
 const [balances,setBalances]=useState<Balance[]>([])
 const [sales,setSales]=useState<DirectSale[]>([])
 const [items,setItems]=useState<Item[]>([])
 const [entries,setEntries]=useState<Entry[]>([])
 const [payments,setPayments]=useState<Payment[]>([])
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [search,setSearch]=useState('')
 const [tab,setTab]=useState<'new'|'history'>('new')
 const [partnerId,setPartnerId]=useState('')
 const [locationId,setLocationId]=useState('')
 const [lines,setLines]=useState<Line[]>([emptyLine()])
 const [discount,setDiscount]=useState('0')
 const [dueDate,setDueDate]=useState(today())
 const [paymentMethod,setPaymentMethod]=useState('pix')
 const [paymentAmount,setPaymentAmount]=useState('0')
 const [notes,setNotes]=useState('')

 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:userData,error:userError}=await supabase.auth.getUser()
  if(userError||!userData.user){setError('Não foi possível identificar o usuário conectado.');setLoading(false);return}
  const {data:member,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',userData.user.id).eq('is_active',true).single()
  if(memberError||!member){setError('Empresa ativa não encontrada.');setLoading(false);return}
  const company=member.company_id as string
  const [p,l,pr,b,s,i,e] = await Promise.all([
   supabase.from('partners').select('id,name,trade_name,partner_type,is_active').eq('company_id',company).eq('is_active',true).in('partner_type',['direct_sale','both']).order('name'),
   supabase.from('stock_locations').select('id,name,location_type').eq('company_id',company).eq('is_active',true).in('location_type',['own','production']).order('name'),
   supabase.from('products').select('id,code,name,sale_price,unit:measure_units(code)').eq('company_id',company).eq('product_type','finished').eq('is_active',true).order('name'),
   supabase.from('stock_balances').select('product_id,stock_location_id,quantity_on_hand,expiration_date').eq('company_id',company).gt('quantity_on_hand',0),
   supabase.from('direct_sales').select('id,sale_number,partner_name,subtotal,discount_amount,total_amount,due_date,status,notes,created_at').eq('company_id',company).order('created_at',{ascending:false}).limit(200),
   supabase.from('direct_sale_items').select('direct_sale_id,quantity,unit_price,line_total,product:products(name,unit:measure_units(code))').eq('company_id',company),
   supabase.from('financial_entries').select('id,origin_id,amount,is_cancelled').eq('company_id',company).eq('origin_type','direct_sale')
  ])
  const firstError=p.error||l.error||pr.error||b.error||s.error||i.error||e.error
  if(firstError){setError(firstError.message);setLoading(false);return}
  const entryRows=(e.data||[]) as Entry[]
  const entryIds=entryRows.map(x=>x.id)
  const pay=entryIds.length?await supabase.from('financial_payments').select('financial_entry_id,amount,paid_at,payment_method').eq('company_id',company).in('financial_entry_id',entryIds):{data:[],error:null}
  if(pay.error){setError(pay.error.message);setLoading(false);return}
  setPartners((p.data||[]) as Partner[]);setLocations((l.data||[]) as Location[])
  setProducts((pr.data||[]) as unknown as Product[]);setBalances((b.data||[]) as Balance[])
  setSales((s.data||[]) as DirectSale[]);setItems((i.data||[]) as unknown as Item[])
  setEntries(entryRows);setPayments((pay.data||[]) as Payment[])
  if(!partnerId&&p.data?.length)setPartnerId(p.data[0].id)
  if(!locationId&&l.data?.length)setLocationId(l.data.find(x=>x.location_type==='own')?.id||l.data[0].id)
  setLoading(false)
 },[partnerId,locationId])
 useEffect(()=>{void load()},[load])

 const stockFor=(productId:string)=>balances.filter(b=>b.product_id===productId&&b.stock_location_id===locationId&&(!b.expiration_date||b.expiration_date>=today())).reduce((sum,b)=>sum+Number(b.quantity_on_hand||0),0)
 const subtotal=lines.reduce((sum,line)=>sum+Math.max(0,Number(line.quantity||0))*Math.max(0,Number(line.unit_price||0)),0)
 const discountValue=Math.max(0,Number(discount||0))
 const total=Math.max(0,subtotal-discountValue)
 const paid=Math.max(0,Number(paymentAmount||0))
 const filtered=sales.filter(s=>[s.sale_number,s.partner_name,s.status].join(' ').toLowerCase().includes(search.toLowerCase()))
 const entryFor=(saleId:string)=>entries.find(e=>e.origin_id===saleId)
 const paidFor=(saleId:string)=>{const entry=entryFor(saleId);return entry?payments.filter(p=>p.financial_entry_id===entry.id).reduce((sum,p)=>sum+Number(p.amount||0),0):0}
 const updateLine=(index:number,patch:Partial<Line>)=>setLines(old=>old.map((line,i)=>i===index?{...line,...patch}:line))
 const selectProduct=(index:number,id:string)=>{const product=products.find(p=>p.id===id);updateLine(index,{product_id:id,unit_price:String(product?.sale_price||0)})}
 const reset=()=>{setLines([emptyLine()]);setDiscount('0');setDueDate(today());setPaymentAmount('0');setPaymentMethod('pix');setNotes('')}

 async function submit(event:FormEvent){
  event.preventDefault()
  if(!supabase)return
  if(!partnerId||!locationId){setError('Selecione o estabelecimento e o local de saída.');return}
  if(!lines.length||lines.some(x=>!x.product_id||Number(x.quantity)<=0||Number(x.unit_price)<=0)){setError('Confira os produtos, quantidades e preços.');return}
  if(discountValue>=subtotal){setError('O desconto deve ser menor que o subtotal.');return}
  if(paid>total){setError('O recebimento inicial não pode superar o total.');return}
  for(const line of lines){if(stockFor(line.product_id)<Number(line.quantity)){const p=products.find(x=>x.id===line.product_id);setError('Estoque insuficiente para '+(p?.name||'o produto')+'.');return}}
  setBusy(true);setError('');setNotice('')
  const paymentPayload=paid>0?[{payment_method:paymentMethod,amount:paid}]:[]
  const {data,error:rpcError}=await supabase.rpc('create_direct_sale',{
   p_partner_id:partnerId,p_stock_location_id:locationId,
   p_items:lines.map(x=>({product_id:x.product_id,quantity:Number(x.quantity),unit_price:Number(x.unit_price)})),
   p_payments:paymentPayload,p_discount_amount:discountValue,p_due_date:dueDate,p_notes:notes.trim()||null
  })
  setBusy(false)
  if(rpcError){setError(rpcError.message);return}
  const result=data as {sale_number:string;total_amount:number;balance_amount:number}
  setNotice('Venda direta '+result.sale_number+' registrada. Total: '+money(result.total_amount)+(result.balance_amount>0?' • A receber: '+money(result.balance_amount):''))
  reset();await load()
 }

 return <div className="direct-sales-module">
  <div className="welcome-row"><div><p className="eyebrow">COMERCIAL • FORNECIMENTO B2B</p><h1>Venda direta</h1><p className="muted">Venda brownies diretamente para restaurantes e estabelecimentos.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
  <div className="sales-tabs">
   <button className={tab==='new'?'active':''} onClick={()=>setTab('new')}><ShoppingBag size={15}/> Nova venda</button>
   <button className={tab==='history'?'active':''} onClick={()=>setTab('history')}><ClipboardList size={15}/> Histórico</button>
  </div>
  {error&&<div className="catalog-error"><AlertCircle size={16}/>{error}</div>}
  {notice&&<div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
  {loading?<div className="catalog-empty">Carregando venda direta...</div>:tab==='new'?<form className="direct-sales-form" onSubmit={submit}>
   <section className="direct-sales-card">
    <div className="sales-panel-heading"><div><h2>Dados do pedido</h2><p>O estabelecimento é selecionado no cadastro compartilhado de parceiros.</p></div></div>
    {!partners.length?<div className="catalog-empty"><strong>Nenhum parceiro ativo</strong><span>Cadastre o restaurante em Cadastros → Parceiros antes de registrar uma venda.</span></div>:<>
     <div className="direct-sales-fields">
      <label>Estabelecimento comprador *<select required value={partnerId} onChange={e=>setPartnerId(e.target.value)}><option value="">Selecione</option>{partners.map(p=><option key={p.id} value={p.id}>{p.trade_name||p.name}</option>)}</select></label>
      <label>Local de saída do estoque *<select required value={locationId} onChange={e=>setLocationId(e.target.value)}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <label>Vencimento do recebimento *<input type="date" required value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label>
     </div>
     <div className="direct-sales-heading"><div><h3>Produtos</h3><p>O preço pode ser negociado por pedido.</p></div><button type="button" className="secondary-button" onClick={()=>setLines(old=>[...old,emptyLine()])}><Plus size={14}/> Adicionar item</button></div>
     {lines.map((line,index)=>{const product=products.find(p=>p.id===line.product_id);return <div className="direct-sales-line" key={index}>
      <div className="direct-sales-line-top"><strong>Item {index+1}</strong><button type="button" className="table-icon-button" disabled={lines.length===1} onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))}><X size={15}/></button></div>
      <div className="direct-sales-line-grid">
       <label>Produto *<select required value={line.product_id} onChange={e=>selectProduct(index,e.target.value)}><option value="">Selecione o produto</option>{products.filter(p=>stockFor(p.id)>0||p.id===line.product_id).map(p=><option key={p.id} value={p.id}>{p.code} — {p.name} ({stockFor(p.id).toLocaleString('pt-BR',{maximumFractionDigits:3})} disponível)</option>)}</select></label>
       <label>Quantidade *<input required type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>updateLine(index,{quantity:e.target.value})}/></label>
       <label>Preço unitário (R$) *<input required type="number" min="0.01" step="0.01" value={line.unit_price} onChange={e=>updateLine(index,{unit_price:e.target.value})}/></label>
      </div>
      {product&&<div className="direct-sales-stock"><span>Disponível: <strong>{stockFor(product.id).toLocaleString('pt-BR',{maximumFractionDigits:3})} {product.unit?.code||''}</strong></span><span>Total do item: <strong>{money(Number(line.quantity||0)*Number(line.unit_price||0))}</strong></span></div>}
     </div>})}
     <label className="direct-sales-notes">Observações<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Ex.: utilização em sobremesa do restaurante"/></label>
    </>}
   </section>
   {!!partners.length&&<aside className="direct-sales-checkout">
    <div className="sales-panel-heading"><div><h2>Resumo e recebimento</h2><p>Registre o valor recebido agora. O saldo ficará no Financeiro.</p></div></div>
    <div className="sales-total-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
    <label className="direct-sales-discount">Desconto (R$)<input type="number" min="0" max={Math.max(0,subtotal-0.01)} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label>
    <div className="sales-total-row grand"><span>Total</span><strong>{money(total)}</strong></div>
    <label>Recebido agora (R$)<input type="number" min="0" max={total} step="0.01" value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)}/></label>
    {paid>0&&<label>Forma de pagamento<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}>{methods.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label>}
    <div className="direct-sales-balance"><span>Saldo a receber</span><strong>{money(Math.max(0,total-paid))}</strong></div>
    <button className="primary-button" disabled={busy||!partnerId||!locationId||!lines.some(x=>x.product_id)}>{busy?'Registrando...':'Confirmar venda direta'}</button>
   </aside>}
  </form>:<section className="sales-history-card">
   <div className="sales-panel-heading"><div><h2>Histórico de venda direta</h2><p>Pedidos registrados para restaurantes e estabelecimentos.</p></div><label className="catalog-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar pedido ou parceiro..."/></label></div>
   {filtered.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Pedido</th><th>Estabelecimento</th><th>Data</th><th>Vencimento</th><th>Total</th><th>Recebido</th><th>A receber</th><th>Status</th></tr></thead><tbody>{filtered.map(s=>{const entry=entryFor(s.id);const received=paidFor(s.id);const balance=entry?.is_cancelled?0:Math.max(0,Number(s.total_amount)-received);return <tr key={s.id}><td><strong>{s.sale_number}</strong></td><td>{s.partner_name}</td><td>{new Date(s.created_at).toLocaleDateString('pt-BR')}</td><td>{dateLabel(s.due_date)}</td><td>{money(s.total_amount)}</td><td>{money(received)}</td><td><strong>{money(balance)}</strong></td><td><span className={'status-pill '+(s.status==='cancelled'?'cancelled':balance<=0?'received':'pending')}>{s.status==='cancelled'?'Cancelada':balance<=0?'Quitada':received>0?'Parcial':'Pendente'}</span></td></tr>})}</tbody></table></div>:<div className="catalog-empty"><ShoppingBag size={24}/><strong>Nenhuma venda direta registrada</strong><span>Os pedidos confirmados aparecerão aqui.</span></div>}
   <div className="direct-sales-history-items">{filtered.slice(0,1).map(s=><div key={s.id}><strong>Itens do pedido mais recente: {s.sale_number}</strong>{items.filter(i=>i.direct_sale_id===s.id).map((i,index)=><span key={index}>{i.product?.name||'Produto'} · {Number(i.quantity).toLocaleString('pt-BR')} × {money(Number(i.unit_price))}</span>)}</div>)}</div>
  </section>}
 </div>
}
