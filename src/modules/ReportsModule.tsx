import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Download, Factory, Package, RefreshCw, ShoppingBag, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Sale = { id:string; sale_number:string; status:string; subtotal:number; discount_amount:number; total_amount:number; created_at:string }
type SaleItem = { sale_id:string; product_id:string; quantity:number; unit_price:number; unit_cost:number; line_total:number; product?:{name:string;code:string}|null }
type Entry = { id:string; direction:'income'|'expense'; description:string; category:string; amount:number; due_date:string; is_cancelled:boolean }
type Payment = { financial_entry_id:string; amount:number; paid_at:string }
type Production = { id:string; batch_code:string; produced_quantity:number|null; total_cost:number; unit_cost:number; status:string; completed_at:string|null; product?:{name:string}|null }
type Purchase = { id:string; document_number:string|null; total_amount:number; status:string; received_at:string|null; purchased_at:string; notes:string|null; supplier?:{name:string;trade_name:string|null}|null }
type PurchaseLine = { id:string; purchase_id:string; quantity:number; purchase_quantity:number|null; purchase_unit_label:string|null; package_unit_cost:number|null; unit_cost:number; line_total:number; lot_code:string|null; expiration_date:string|null; product?:{name:string;code:string;unit?:{code:string}|null}|null }
type Consumption = { id:string; product_id:string; quantity_delta:number; unit_cost:number; created_at:string; product?:{name:string;code:string;product_type:string;unit?:{code:string}|null}|null }
const money=(v:number)=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const qty=(v:number)=>Number(v||0).toLocaleString('pt-BR',{maximumFractionDigits:3})
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
const monthStart=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),'01'].join('-')}
const dateLabel=(v:string|null)=>v?new Date(v).toLocaleDateString('pt-BR'):'—'

export default function ReportsModule(){
 const [from,setFrom]=useState(monthStart())
 const [to,setTo]=useState(today())
 const [sales,setSales]=useState<Sale[]>([])
 const [items,setItems]=useState<SaleItem[]>([])
 const [entries,setEntries]=useState<Entry[]>([])
 const [payments,setPayments]=useState<Payment[]>([])
 const [production,setProduction]=useState<Production[]>([])
 const [purchases,setPurchases]=useState<Purchase[]>([])
 const [purchaseLines,setPurchaseLines]=useState<PurchaseLine[]>([])
 const [purchaseSearch,setPurchaseSearch]=useState('')
 const [expandedPurchase,setExpandedPurchase]=useState('')
 const [consumption,setConsumption]=useState<Consumption[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [tab,setTab]=useState<'sales'|'finance'|'production'|'purchases'|'consumption'>('sales')

 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:userData,error:userError}=await supabase.auth.getUser()
  if(userError||!userData.user){setError('Não foi possível identificar o usuário conectado.');setLoading(false);return}
  const {data:member,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',userData.user.id).eq('is_active',true).single()
  if(memberError||!member){setError('Empresa ativa não encontrada para este acesso.');setLoading(false);return}
  const company=member.company_id as string
  const start=new Date(from+'T00:00:00').toISOString()
  const end=new Date(to+'T23:59:59.999').toISOString()
  const [saleRes,entryRes,paymentRes,productionRes,purchaseRes,consumptionRes]=await Promise.all([
   supabase.from('sales').select('id,sale_number,status,subtotal,discount_amount,total_amount,created_at').eq('company_id',company).gte('created_at',start).lte('created_at',end).order('created_at',{ascending:false}).limit(1000),
   supabase.from('financial_entries').select('id,direction,description,category,amount,due_date,is_cancelled').eq('company_id',company),
   supabase.from('financial_payments').select('financial_entry_id,amount,paid_at').eq('company_id',company).gte('paid_at',from).lte('paid_at',to),
   supabase.from('production_orders').select('id,batch_code,produced_quantity,total_cost,unit_cost,status,completed_at,product:products(name)').eq('company_id',company).eq('status','completed').gte('completed_at',start).lte('completed_at',end).order('completed_at',{ascending:false}).limit(1000),
   supabase.from('purchase_orders').select('id,document_number,total_amount,status,received_at,purchased_at,notes,supplier:suppliers(name,trade_name)').eq('company_id',company).gte('purchased_at',from).lte('purchased_at',to).order('purchased_at',{ascending:false}).limit(1000),
   supabase.from('stock_movements').select('id,product_id,quantity_delta,unit_cost,created_at,product:products(name,code,product_type,unit:measure_units(code))').eq('company_id',company).eq('movement_type','production_consumption').gte('created_at',start).lte('created_at',end).order('created_at',{ascending:false}).limit(5000)
  ])
  const firstError=saleRes.error||entryRes.error||paymentRes.error||productionRes.error||purchaseRes.error||consumptionRes.error
  if(firstError){setError(firstError.message);setLoading(false);return}
  const saleRows=(saleRes.data||[]) as Sale[]
  const ids=saleRows.map(s=>s.id)
  let itemRows:SaleItem[]=[]
  if(ids.length){
   const {data:itemData,error:itemError}=await supabase.from('sale_items').select('sale_id,product_id,quantity,unit_price,unit_cost,line_total,product:products(name,code)').eq('company_id',company).in('sale_id',ids)
   if(itemError){setError(itemError.message);setLoading(false);return}
   itemRows=(itemData||[]) as unknown as SaleItem[]
  }
  setSales(saleRows);setItems(itemRows);setEntries((entryRes.data||[]) as Entry[]);setPayments((paymentRes.data||[]) as Payment[])
  setProduction((productionRes.data||[]) as unknown as Production[]);setPurchases((purchaseRes.data||[]) as unknown as Purchase[]);
  const purchaseIds=(purchaseRes.data||[]).map(p=>p.id)
  if(purchaseIds.length){const {data:lineData,error:lineError}=await supabase.from('purchase_items').select('id,purchase_id,quantity,purchase_quantity,purchase_unit_label,package_unit_cost,unit_cost,line_total,lot_code,expiration_date,product:products(name,code,unit:measure_units(code))').eq('company_id',company).in('purchase_id',purchaseIds);if(lineError){setError(lineError.message);setLoading(false);return}setPurchaseLines((lineData||[]) as unknown as PurchaseLine[])}else setPurchaseLines([])
  setConsumption((consumptionRes.data||[]) as unknown as Consumption[])
  setLoading(false)
 },[from,to])
 useEffect(()=>{void load()},[load])

 const validSales=sales.filter(s=>s.status==='completed')
 const saleTotal=validSales.reduce((sum,s)=>sum+Number(s.total_amount||0),0)
 const gross=items.filter(i=>validSales.some(s=>s.id===i.sale_id)).reduce((sum,i)=>sum+Number(i.line_total||0),0)
 const cogs=items.filter(i=>validSales.some(s=>s.id===i.sale_id)).reduce((sum,i)=>sum+Number(i.unit_cost||0)*Number(i.quantity||0),0)
 const grossProfit=gross-cogs
 const receivedIds=new Set(entries.filter(e=>e.direction==='income'&&!e.is_cancelled).map(e=>e.id))
 const expenseIds=new Set(entries.filter(e=>e.direction==='expense'&&!e.is_cancelled).map(e=>e.id))
 const received=payments.filter(p=>receivedIds.has(p.financial_entry_id)).reduce((s,p)=>s+Number(p.amount||0),0)
 const paid=payments.filter(p=>expenseIds.has(p.financial_entry_id)).reduce((s,p)=>s+Number(p.amount||0),0)
 const productRows=useMemo(()=>{
  const map=new Map<string,{name:string;code:string;quantity:number;revenue:number;cost:number}>()
  items.filter(i=>validSales.some(s=>s.id===i.sale_id)).forEach(i=>{
   const key=i.product_id;const old=map.get(key)||{name:i.product?.name||'Produto',code:i.product?.code||'—',quantity:0,revenue:0,cost:0}
   old.quantity+=Number(i.quantity||0);old.revenue+=Number(i.line_total||0);old.cost+=Number(i.unit_cost||0)*Number(i.quantity||0);map.set(key,old)
  })
  return [...map.values()].sort((a,b)=>b.quantity-a.quantity)
 },[items,sales])
 const productionQty=production.reduce((s,p)=>s+Number(p.produced_quantity||0),0)
 const productionCost=production.reduce((s,p)=>s+Number(p.total_cost||0),0)
 const purchaseTotal=purchases.filter(p=>p.status==='received').reduce((s,p)=>s+Number(p.total_amount||0),0)
 const purchaseRows=purchases.filter(p=>[p.document_number||'',p.supplier?.trade_name||'',p.supplier?.name||''].join(' ').toLowerCase().includes(purchaseSearch.toLowerCase()))
 const consumptionRows=useMemo(()=>{
  const map=new Map<string,{id:string;name:string;code:string;unit:string;quantity:number;cost:number}>()
  consumption.forEach(m=>{
   const p=m.product
   if(!p||!['ingredient','packaging'].includes(p.product_type))return
   const old=map.get(m.product_id)||{id:m.product_id,name:p.name,code:p.code||'—',unit:p.unit?.code||'',quantity:0,cost:0}
   old.quantity+=Math.abs(Number(m.quantity_delta||0))
   old.cost+=Math.abs(Number(m.quantity_delta||0))*Number(m.unit_cost||0)
   map.set(m.product_id,old)
  })
  return [...map.values()].sort((a,b)=>b.cost-a.cost)
 },[consumption])
 const monthlyConsumption=useMemo(()=>{
  const map=new Map<string,{month:string;quantity:number;cost:number}>()
  consumption.forEach(m=>{
   if(!m.product||!['ingredient','packaging'].includes(m.product.product_type))return
   const month=m.created_at.slice(0,7)
   const old=map.get(month)||{month,quantity:0,cost:0}
   old.quantity+=Math.abs(Number(m.quantity_delta||0))
   old.cost+=Math.abs(Number(m.quantity_delta||0))*Number(m.unit_cost||0)
   map.set(month,old)
  })
  return [...map.values()].sort((a,b)=>a.month.localeCompare(b.month))
 },[consumption])
 const consumptionTotal=consumptionRows.reduce((sum,r)=>sum+r.cost,0)
 const consumptionQty=consumptionRows.reduce((sum,r)=>sum+r.quantity,0)

 function exportCsv(){
  const rows=[['Relatório Charmell','Período',from,to],[],['Produto','Código','Quantidade vendida','Faturamento','Custo dos itens','Margem bruta']]
  productRows.forEach(p=>rows.push([p.name,p.code,String(p.quantity),p.revenue.toFixed(2),p.cost.toFixed(2),(p.revenue-p.cost).toFixed(2)]))
  const csv=rows.map(row=>row.map(cell=>'"'+String(cell??'').replace(/"/g,'""')+'"').join(';')).join('\r\n')
  const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'})
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='relatorio-charmell-'+from+'-'+to+'.csv';a.click();URL.revokeObjectURL(url)
 }

 return <div className="reports-module">
  <div className="welcome-row"><div><p className="eyebrow">GESTÃO • INDICADORES DO NEGÓCIO</p><h1>Relatórios</h1><p className="muted">Analise vendas, resultado financeiro, produção e compras em um único lugar.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
  <div className="reports-toolbar"><div><label>De <input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>Até <input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label></div><button className="primary-button" onClick={exportCsv} disabled={!productRows.length}><Download size={15}/> Exportar vendas CSV</button></div>
  {error&&<div className="catalog-error"><AlertCircle size={16}/>{error}</div>}
  <div className="reports-tabs"><button className={tab==='sales'?'active':''} onClick={()=>setTab('sales')}><ShoppingBag size={15}/> Vendas</button><button className={tab==='finance'?'active':''} onClick={()=>setTab('finance')}><Wallet size={15}/> Financeiro</button><button className={tab==='production'?'active':''} onClick={()=>setTab('production')}><Factory size={15}/> Produção</button><button className={tab==='purchases'?'active':''} onClick={()=>setTab('purchases')}><ShoppingBag size={15}/> Compras</button><button className={tab==='consumption'?'active':''} onClick={()=>setTab('consumption')}><Package size={15}/> Consumo de insumos</button></div>
  {loading?<div className="catalog-empty">Carregando relatórios...</div>:<>
   {tab==='sales'&&<>
    <div className="reports-metrics"><article><span>Faturamento de vendas</span><strong>{money(saleTotal)}</strong><small>{validSales.length} venda(s) concluída(s)</small></article><article><span>Custo dos produtos vendidos</span><strong>{money(cogs)}</strong><small>Com base no custo gravado em cada item</small></article><article><span>Margem bruta estimada</span><strong>{money(grossProfit)}</strong><small>{gross>0?(grossProfit/gross*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'% do faturamento':'Sem vendas no período'}</small></article><article><span>Descontos concedidos</span><strong>{money(validSales.reduce((s,x)=>s+Number(x.discount_amount||0),0))}</strong><small>Somatório dos descontos das vendas</small></article></div>
    <section className="reports-card"><div className="sales-panel-heading"><div><h2>Produtos mais vendidos</h2><p>Ordenados pela quantidade vendida no período</p></div><span>{productRows.length} produto(s)</span></div>
     {productRows.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto</th><th>Código</th><th>Quantidade</th><th>Faturamento</th><th>Custo</th><th>Margem bruta</th></tr></thead><tbody>{productRows.map((p,i)=><tr key={p.code+'-'+i}><td><strong>{p.name}</strong></td><td>{p.code}</td><td>{qty(p.quantity)}</td><td>{money(p.revenue)}</td><td>{money(p.cost)}</td><td className={p.revenue-p.cost>=0?'report-positive':'report-negative'}>{money(p.revenue-p.cost)}</td></tr>)}</tbody></table></div>:<div className="catalog-empty">Nenhuma venda concluída no período selecionado.</div>}
    </section>
   </>}
   {tab==='finance'&&<>
    <div className="reports-metrics"><article><span>Recebimentos no período</span><strong>{money(received)}</strong><small>Pagamentos vinculados a receitas</small></article><article><span>Pagamentos no período</span><strong>{money(paid)}</strong><small>Pagamentos vinculados a despesas</small></article><article><span>Resultado de caixa</span><strong>{money(received-paid)}</strong><small>Recebido menos pago</small></article><article><span>Compras recebidas</span><strong>{money(purchaseTotal)}</strong><small>{purchases.length} compra(s) recebida(s)</small></article></div>
    <section className="reports-card"><div className="sales-panel-heading"><div><h2>Lançamentos por categoria</h2><p>Valores previstos com vencimento dentro do período</p></div></div>
     {entries.filter(e=>!e.is_cancelled).length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Tipo</th><th>Categoria</th><th>Lançamentos</th><th>Valor previsto</th></tr></thead><tbody>{Object.entries(entries.filter(e=>!e.is_cancelled).reduce((acc,e)=>{const k=e.direction+'|'+e.category;const row=acc[k]||{direction:e.direction,category:e.category,count:0,total:0};row.count++;row.total+=Number(e.amount||0);acc[k]=row;return acc},{} as Record<string,{direction:string;category:string;count:number;total:number}>)).map(([key,r])=><tr key={key}><td>{r.direction==='income'?'Receita':'Despesa'}</td><td>{r.category}</td><td>{r.count}</td><td>{money(r.total)}</td></tr>)}</tbody></table></div>:<div className="catalog-empty">Nenhum lançamento financeiro no período.</div>}
    </section>
   </>}
   {tab==='production'&&<>
    <div className="reports-metrics"><article><span>Unidades produzidas</span><strong>{qty(productionQty)}</strong><small>{production.length} lote(s) concluído(s)</small></article><article><span>Custo total da produção</span><strong>{money(productionCost)}</strong><small>Valor real dos insumos consumidos</small></article><article><span>Custo médio por unidade</span><strong>{money(productionQty?productionCost/productionQty:0)}</strong><small>Produção concluída no período</small></article><article><span>Compras recebidas</span><strong>{money(purchaseTotal)}</strong><small>Entradas registradas no período</small></article></div>
    <section className="reports-card"><div className="sales-panel-heading"><div><h2>Histórico de produção</h2><p>Lotes finalizados no período</p></div></div>
     {production.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Lote</th><th>Produto</th><th>Quantidade</th><th>Custo total</th><th>Custo unitário</th><th>Conclusão</th></tr></thead><tbody>{production.map(p=><tr key={p.id}><td><strong>{p.batch_code}</strong></td><td>{p.product?.name||'Produto'}</td><td>{qty(Number(p.produced_quantity||0))}</td><td>{money(p.total_cost)}</td><td>{money(p.unit_cost)}</td><td>{dateLabel(p.completed_at)}</td></tr>)}</tbody></table></div>:<div className="catalog-empty">Nenhuma produção concluída no período.</div>}
    </section>
   </>}
  </>}
   {tab==='purchases'&&<>
    <div className="reports-toolbar"><div><label>Buscar nota ou fornecedor <input value={purchaseSearch} onChange={e=>setPurchaseSearch(e.target.value)} placeholder="Número da nota ou fornecedor..."/></label></div></div>
    <div className="reports-metrics"><article><span>Compras no período</span><strong>{purchaseRows.length}</strong><small>Inclui rascunhos e recebidas</small></article><article><span>Valor das compras</span><strong>{money(purchaseRows.filter(p=>p.status!=='cancelled').reduce((s,p)=>s+Number(p.total_amount||0),0))}</strong><small>Exclui compras canceladas</small></article><article><span>Compras recebidas</span><strong>{purchaseRows.filter(p=>p.status==='received').length}</strong><small>Com entrada no estoque</small></article><article><span>Em rascunho</span><strong>{purchaseRows.filter(p=>p.status==='draft').length}</strong><small>Aguardando recebimento</small></article></div>
    <section className="reports-card"><div className="sales-panel-heading"><div><h2>Consulta de compras</h2><p>Use o período acima ou busque pelo número da nota e fornecedor. Abra uma compra para consultar os itens.</p></div><span>{purchaseRows.length} registro(s)</span></div>
    {purchaseRows.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Nota / documento</th><th>Fornecedor</th><th>Data</th><th>Itens</th><th>Total</th><th>Situação</th><th>Detalhes</th></tr></thead><tbody>{purchaseRows.map(p=>{const lines=purchaseLines.filter(i=>i.purchase_id===p.id);return <><tr key={p.id}><td><strong>{p.document_number||'Sem documento'}</strong><small>{p.id.slice(0,8).toUpperCase()}</small></td><td>{p.supplier?.trade_name||p.supplier?.name||'—'}</td><td>{dateLabel(p.purchased_at)}</td><td>{lines.length}</td><td>{money(Number(p.total_amount||0))}</td><td>{p.status==='received'?'Recebida':p.status==='draft'?'Rascunho':p.status==='cancelled'?'Cancelada':p.status}</td><td><button className="secondary-button" onClick={()=>setExpandedPurchase(expandedPurchase===p.id?'':p.id)}>{expandedPurchase===p.id?'Ocultar':'Ver itens'}</button></td></tr>{expandedPurchase===p.id&&<tr key={p.id+'-detail'}><td colSpan={7}><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto</th><th>Quantidade</th><th>Custo compra</th><th>Total</th><th>Lote</th><th>Validade</th></tr></thead><tbody>{lines.map(i=><tr key={i.id}><td><strong>{i.product?.name||'Produto'}</strong><small>{i.product?.code||'—'}</small></td><td>{qty(Number(i.purchase_quantity??i.quantity))} {i.purchase_unit_label||i.product?.unit?.code||''}</td><td>{money(Number(i.package_unit_cost??i.unit_cost))}</td><td>{money(Number(i.line_total??Number(i.quantity)*Number(i.unit_cost)))}</td><td>{i.lot_code||'—'}</td><td>{dateLabel(i.expiration_date)}</td></tr>)}</tbody></table></div>{p.notes&&<p className="catalog-footnote">Observações: {p.notes}</p>}</td></tr>}</>})}</tbody></table></div>:<div className="catalog-empty">Nenhuma compra encontrada no período.</div>}
    </section>
   </>}
   {tab==='consumption'&&<>
    <div className="reports-metrics"><article><span>Gasto com insumos consumidos</span><strong>{money(consumptionTotal)}</strong><small>Custo dos lotes efetivamente consumidos</small></article><article><span>Quantidade consumida</span><strong>{qty(consumptionQty)}</strong><small>Soma de ingredientes e embalagens</small></article><article><span>Insumos utilizados</span><strong>{consumptionRows.length}</strong><small>Itens diferentes no período</small></article><article><span>Média mensal de gasto</span><strong>{money(monthlyConsumption.length?consumptionTotal/monthlyConsumption.length:0)}</strong><small>Considera meses com movimentação</small></article></div>
    <section className="reports-card"><div className="sales-panel-heading"><div><h2>Consumo por insumo</h2><p>Ordenado pelo maior custo consumido; use esta lista para planejar cotações e compras em volume</p></div><span>{consumptionRows.length} item(ns)</span></div>
     {consumptionRows.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Insumo / embalagem</th><th>Código</th><th>Quantidade consumida</th><th>Custo médio</th><th>Gasto no período</th></tr></thead><tbody>{consumptionRows.map(r=><tr key={r.id}><td><strong>{r.name}</strong></td><td>{r.code}</td><td>{qty(r.quantity)} {r.unit}</td><td>{money(r.quantity?r.cost/r.quantity:0)}</td><td><strong>{money(r.cost)}</strong></td></tr>)}</tbody></table></div>:<div className="catalog-empty">Nenhum consumo de insumos registrado no período. O relatório considera o consumo realizado nas ordens de produção concluídas.</div>}
    </section>
    <section className="reports-card"><div className="sales-panel-heading"><div><h2>Gasto mês a mês</h2><p>Compare o consumo e o custo dos insumos em cada mês do período selecionado</p></div></div>
     {monthlyConsumption.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Mês</th><th>Quantidade consumida</th><th>Gasto no mês</th></tr></thead><tbody>{monthlyConsumption.map(r=><tr key={r.month}><td><strong>{new Date(r.month+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</strong></td><td>{qty(r.quantity)}</td><td><strong>{money(r.cost)}</strong></td></tr>)}</tbody></table></div>:<div className="catalog-empty">Sem consumo no período.</div>}
    </section>
    <p className="catalog-footnote">O gasto é calculado pela quantidade efetivamente baixada na produção multiplicada pelo custo do lote consumido. Não representa necessariamente o valor pago no mês: compras antecipadas, variações de preço e estoque remanescente são considerados separadamente. Para negociar descontos por volume, use a quantidade consumida e compare com o saldo atual antes de fechar o pedido.</p>
   </>}
  <p className="catalog-footnote">Os relatórios consideram os registros existentes no período selecionado. A margem bruta usa o custo histórico gravado nos itens da venda e não representa lucro líquido: despesas operacionais e outros custos devem ser considerados à parte.</p>
 </div>
}
