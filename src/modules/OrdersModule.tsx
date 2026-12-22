import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, Check, ClipboardList, PackageCheck, Plus, RefreshCw, Search, ShoppingBag, Truck, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
type Partner={id:string;name:string;trade_name:string|null;partner_type:string}
type Product={id:string;code:string;name:string;sale_price:number;unit?:{code:string}|null}
type Location={id:string;name:string;location_type:string}
type Line={product_id:string;quantity:string;unit_price:string}
type Order={id:string;order_number:string;customer_name:string;delivery_date:string;delivery_method:string;delivery_address:string|null;subtotal:number;discount_amount:number;total_amount:number;status:string;notes:string|null;created_at:string}
type Item={customer_order_id:string;product_name:string;quantity:number;unit_price:number;line_total:number}
const money=(v:number)=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
const dateLabel=(v:string)=>new Date(v+'T12:00:00').toLocaleDateString('pt-BR')
const emptyLine=():Line=>({product_id:'',quantity:'1',unit_price:'0'})
const methods=[{value:'cash',label:'Dinheiro'},{value:'pix',label:'Pix'},{value:'debit_card',label:'Cartão de débito'},{value:'credit_card',label:'Cartão de crédito'},{value:'bank_transfer',label:'Transferência'},{value:'other',label:'Outro'}]
const statusLabel:Record<string,string>={confirmed:'Confirmada',in_production:'Em produção',ready:'Pronta',delivered:'Entregue',cancelled:'Cancelada'}
export default function OrdersModule(){
 const [partners,setPartners]=useState<Partner[]>([]),[products,setProducts]=useState<Product[]>([]),[locations,setLocations]=useState<Location[]>([])
 const [orders,setOrders]=useState<Order[]>([]),[items,setItems]=useState<Item[]>([])
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[search,setSearch]=useState('')
 const [tab,setTab]=useState<'new'|'history'>('new'),[partnerId,setPartnerId]=useState(''),[deliveryDate,setDeliveryDate]=useState(today())
 const [deliveryMethod,setDeliveryMethod]=useState('delivery'),[deliveryAddress,setDeliveryAddress]=useState('')
 const [lines,setLines]=useState<Line[]>([emptyLine()]),[discount,setDiscount]=useState('0'),[notes,setNotes]=useState('')
 const [locationId,setLocationId]=useState(''),[deliveryPayment,setDeliveryPayment]=useState('0'),[paymentMethod,setPaymentMethod]=useState('pix')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:u,error:ue}=await supabase.auth.getUser()
  if(ue||!u.user){setError('Não foi possível identificar o usuário conectado.');setLoading(false);return}
  const {data:m,error:me}=await supabase.from('company_members').select('company_id').eq('user_id',u.user.id).eq('is_active',true).single()
  if(me||!m){setError('Empresa ativa não encontrada.');setLoading(false);return}
  const company=m.company_id as string
  const [p,pr,l,o,i]=await Promise.all([
   supabase.from('partners').select('id,name,trade_name,partner_type').eq('company_id',company).eq('is_active',true).order('name'),
   supabase.from('products').select('id,code,name,sale_price,unit:measure_units(code)').eq('company_id',company).eq('product_type','finished').eq('is_active',true).order('name'),
   supabase.from('stock_locations').select('id,name,location_type').eq('company_id',company).eq('is_active',true).in('location_type',['own','production']).order('name'),
   supabase.from('customer_orders').select('id,order_number,customer_name,delivery_date,delivery_method,delivery_address,subtotal,discount_amount,total_amount,status,notes,created_at').eq('company_id',company).order('created_at',{ascending:false}).limit(200),
   supabase.from('customer_order_items').select('customer_order_id,product_name,quantity,unit_price,line_total').eq('company_id',company)
  ])
  const failure=p.error||pr.error||l.error||o.error||i.error
  if(failure){setError(failure.message);setLoading(false);return}
  setPartners((p.data||[]) as Partner[]);setProducts((pr.data||[]) as unknown as Product[]);setLocations((l.data||[]) as Location[])
  setOrders((o.data||[]) as Order[]);setItems((i.data||[]) as Item[])
  if(!partnerId&&p.data?.length)setPartnerId(p.data[0].id)
  if(!locationId&&l.data?.length)setLocationId(l.data.find(x=>x.location_type==='own')?.id||l.data[0].id)
  setLoading(false)
 },[partnerId,locationId])
 useEffect(()=>{void load()},[load])
 const subtotal=lines.reduce((sum,x)=>sum+Math.max(0,Number(x.quantity||0))*Math.max(0,Number(x.unit_price||0)),0)
 const discountValue=Math.max(0,Number(discount||0)),total=Math.max(0,subtotal-discountValue)
 const filtered=useMemo(()=>orders.filter(o=>[o.order_number,o.customer_name,statusLabel[o.status]||o.status].join(' ').toLowerCase().includes(search.toLowerCase())),[orders,search])
 const updateLine=(index:number,patch:Partial<Line>)=>setLines(old=>old.map((x,i)=>i===index?{...x,...patch}:x))
 const selectProduct=(index:number,id:string)=>{const p=products.find(x=>x.id===id);updateLine(index,{product_id:id,unit_price:String(p?.sale_price||0)})}
 const reset=()=>{setLines([emptyLine()]);setDiscount('0');setNotes('');setDeliveryAddress('');setDeliveryDate(today());setDeliveryMethod('delivery')}
 async function submit(event:FormEvent){
  event.preventDefault();if(!supabase)return
  if(!partnerId){setError('Selecione um cliente no cadastro de Parceiros.');return}
  if(lines.some(x=>!x.product_id||Number(x.quantity)<=0||Number(x.unit_price)<=0)){setError('Confira os produtos, quantidades e preços.');return}
  if(discountValue>=subtotal){setError('O desconto deve ser menor que o subtotal.');return}
  if(deliveryMethod==='delivery'&&!deliveryAddress.trim()){setError('Informe o endereço de entrega.');return}
  setBusy(true);setError('');setNotice('')
  const {data,error:e}=await supabase.rpc('create_customer_order',{p_partner_id:partnerId,p_delivery_date:deliveryDate,p_delivery_method:deliveryMethod,p_delivery_address:deliveryMethod==='delivery'?deliveryAddress.trim():null,p_items:lines.map(x=>({product_id:x.product_id,quantity:Number(x.quantity),unit_price:Number(x.unit_price)})),p_discount_amount:discountValue,p_notes:notes.trim()||null})
  setBusy(false);if(e){setError(e.message);return}
  const result=data as {order_number:string;total_amount:number}
  setNotice('Encomenda '+result.order_number+' registrada. Total: '+money(result.total_amount)+'. Estoque ainda não foi movimentado.')
  reset();await load()
 }
 async function changeStatus(order:Order,next:string){
  if(!supabase)return
  let reason:string|null=null
  if(next==='cancelled'){reason=window.prompt('Informe o motivo do cancelamento:');if(!reason?.trim())return}
  setBusy(true);setError('');setNotice('')
  const {error:e}=await supabase.rpc('set_customer_order_status',{p_order_id:order.id,p_status:next,p_reason:reason})
  setBusy(false);if(e){setError(e.message);return}
  setNotice('Encomenda '+order.order_number+': '+statusLabel[next].toLowerCase()+'.');await load()
 }
 async function deliver(order:Order){
  if(!supabase||!locationId)return
  const amount=Math.max(0,Number(deliveryPayment||0))
  if(amount>Number(order.total_amount)){setError('O recebimento não pode superar o total da encomenda.');return}
  setBusy(true);setError('');setNotice('')
  const payments=amount>0?[{payment_method:paymentMethod,amount}]:[]
  const {data,error:e}=await supabase.rpc('deliver_customer_order',{p_order_id:order.id,p_stock_location_id:locationId,p_payments:payments})
  setBusy(false);if(e){setError(e.message);return}
  const result=data as {balance_amount:number}
  setNotice('Encomenda '+order.order_number+' entregue. '+(result.balance_amount>0?'Saldo a receber: '+money(result.balance_amount):'Pagamento quitado.')+' Estoque baixado por lote.')
  setDeliveryPayment('0');await load()
 }
 return <div className="orders-module">
  <div className="welcome-row"><div><p className="eyebrow">COMERCIAL • PEDIDOS SOB ENCOMENDA</p><h1>Encomendas</h1><p className="muted">Registre pedidos, acompanhe a produção e controle a entrega ao cliente.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
  <div className="sales-tabs"><button className={tab==='new'?'active':''} onClick={()=>setTab('new')}><Plus size={15}/> Nova encomenda</button><button className={tab==='history'?'active':''} onClick={()=>setTab('history')}><ClipboardList size={15}/> Pedidos e acompanhamento</button></div>
  {error&&<div className="catalog-error"><AlertCircle size={16}/>{error}</div>}
  {notice&&<div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
  {loading?<div className="catalog-empty">Carregando encomendas...</div>:tab==='new'?<form className="orders-form" onSubmit={submit}>
   <section className="direct-sales-card"><div className="sales-panel-heading"><div><h2>Dados da encomenda</h2><p>O cliente deve estar cadastrado em Cadastros → Parceiros.</p></div></div>
    {!partners.length?<div className="catalog-empty"><strong>Nenhum cliente cadastrado</strong><span>Cadastre uma pessoa ou estabelecimento em Parceiros antes de registrar o pedido.</span></div>:<>
     <div className="direct-sales-fields"><label>Cliente *<select required value={partnerId} onChange={e=>setPartnerId(e.target.value)}><option value="">Selecione</option>{partners.map(p=><option key={p.id} value={p.id}>{p.name}{p.partner_type==='customer'?' • Cliente':''}</option>)}</select></label>
      <label>Data de entrega *<input type="date" required min={today()} value={deliveryDate} onChange={e=>setDeliveryDate(e.target.value)}/></label>
      <label>Forma de entrega *<select value={deliveryMethod} onChange={e=>setDeliveryMethod(e.target.value)}><option value="delivery">Entrega pela Charmell</option><option value="pickup">Retirada pelo cliente</option></select></label>
      {deliveryMethod==='delivery'&&<label className="span-2">Endereço de entrega *<input required value={deliveryAddress} onChange={e=>setDeliveryAddress(e.target.value)} placeholder="Rua, número, bairro, cidade"/></label>}</div>
     <div className="direct-sales-heading"><div><h3>Produtos</h3><p>Informe os itens e o preço combinado com o cliente.</p></div><button type="button" className="secondary-button" onClick={()=>setLines(old=>[...old,emptyLine()])}><Plus size={14}/> Adicionar item</button></div>
     {lines.map((line,index)=>{const product=products.find(p=>p.id===line.product_id);return <div className="direct-sales-line" key={index}><div className="direct-sales-line-top"><strong>Item {index+1}</strong><button type="button" className="table-icon-button" disabled={lines.length===1} onClick={()=>setLines(old=>old.filter((_,i)=>i!==index))}><X size={15}/></button></div>
      <div className="direct-sales-line-grid"><label>Produto acabado *<select required value={line.product_id} onChange={e=>selectProduct(index,e.target.value)}><option value="">Selecione o produto</option>{products.map(p=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label><label>Quantidade *<input required type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>updateLine(index,{quantity:e.target.value})}/></label><label>Preço unitário (R$) *<input required type="number" min="0.01" step="0.01" value={line.unit_price} onChange={e=>updateLine(index,{unit_price:e.target.value})}/></label></div>
      {product&&<div className="direct-sales-stock"><span>Unidade: <strong>{product.unit?.code||'un.'}</strong></span><span>Total do item: <strong>{money(Number(line.quantity||0)*Number(line.unit_price||0))}</strong></span></div>}</div>})}
     <label className="direct-sales-notes">Observações<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Detalhes do pedido, sabor, embalagem ou personalização..."/></label>
    </>}
   </section>
   {!!partners.length&&<aside className="direct-sales-checkout"><div className="sales-panel-heading"><div><h2>Resumo do pedido</h2><p>O recebimento será registrado na entrega.</p></div></div><div className="sales-total-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div><label className="direct-sales-discount">Desconto (R$)<input type="number" min="0" max={Math.max(0,subtotal-0.01)} step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><div className="sales-total-row grand"><span>Total da encomenda</span><strong>{money(total)}</strong></div><div className="orders-stock-note"><PackageCheck size={16}/> Nenhuma baixa de estoque nesta etapa.</div><button className="primary-button" disabled={busy||!partnerId||!lines.some(x=>x.product_id)}>{busy?'Registrando...':'Registrar encomenda'}</button></aside>}
  </form>:<section className="sales-history-card"><div className="sales-panel-heading"><div><h2>Acompanhamento das encomendas</h2><p>Avance o pedido conforme a produção e a entrega acontecerem.</p></div><label className="catalog-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar pedido ou cliente..."/></label></div>
   <div className="orders-delivery-settings"><label>Local de estoque para a entrega<select value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="">Selecione</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Recebido na entrega (R$)<input type="number" min="0" step="0.01" value={deliveryPayment} onChange={e=>setDeliveryPayment(e.target.value)}/></label><label>Forma de pagamento<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}>{methods.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label></div>
   {filtered.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Pedido</th><th>Cliente / entrega</th><th>Data</th><th>Total</th><th>Itens</th><th>Status</th><th>Ações</th></tr></thead><tbody>{filtered.map(order=><tr key={order.id}><td><strong>{order.order_number}</strong><small>{new Date(order.created_at).toLocaleDateString('pt-BR')}</small></td><td>{order.customer_name}<small>{order.delivery_method==='delivery'?order.delivery_address:'Retirada pelo cliente'}</small></td><td>{dateLabel(order.delivery_date)}</td><td><strong>{money(order.total_amount)}</strong></td><td>{items.filter(i=>i.customer_order_id===order.id).map((i,index)=><small key={index}>{i.product_name} · {Number(i.quantity).toLocaleString('pt-BR')} × {money(Number(i.unit_price))}</small>)}</td><td><span className={'status-pill '+(order.status==='cancelled'?'cancelled':order.status==='delivered'?'received':order.status==='ready'?'pending':'')}>{statusLabel[order.status]||order.status}</span></td><td><div className="orders-actions">{order.status==='confirmed'&&<button className="secondary-button" disabled={busy} onClick={()=>void changeStatus(order,'in_production')}>Iniciar produção</button>}{order.status==='in_production'&&<button className="secondary-button" disabled={busy} onClick={()=>void changeStatus(order,'ready')}>Marcar pronta</button>}{order.status==='ready'&&<button className="primary-button" disabled={busy||!locationId} onClick={()=>void deliver(order)}><Truck size={13}/> Entregar</button>}{['confirmed','in_production','ready'].includes(order.status)&&<button className="table-icon-button" disabled={busy} title="Cancelar encomenda" onClick={()=>void changeStatus(order,'cancelled')}><X size={15}/></button>}</div></td></tr>)}</tbody></table></div>:<div className="catalog-empty"><ShoppingBag size={24}/><strong>Nenhuma encomenda registrada</strong><span>Os pedidos aparecerão aqui para acompanhamento.</span></div>}
   <p className="catalog-footnote">A entrega baixa o estoque por lote seguindo FEFO e gera o lançamento a receber no Financeiro. O pagamento informado é conciliado nessa mesma operação.</p>
  </section>}
 </div>
}
