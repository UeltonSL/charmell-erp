import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, ArrowDownRight, ArrowLeftRight, ArrowUpRight, Boxes, CalendarClock, Check, ClipboardCheck, Plus, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Product = { id:string; code:string; name:string; product_type:string; minimum_stock:number; manages_expiration:boolean; average_cost:number; unit?:{code:string}|null }
type Location = { id:string; name:string; location_type:string }
type Balance = { lot_id:string; product_id:string; stock_location_id:string; lot_code:string; manufacture_date:string|null; expiration_date:string|null; initial_quantity:number; unit_cost:number; quantity_on_hand:number }
type Movement = { id:string; product_id:string; stock_location_id:string; lot_id:string; movement_type:string; quantity_delta:number; unit_cost:number; notes:string|null; created_at:string }
type Count = { id:string; count_code:string; stock_location_id:string; notes:string|null; counted_at:string; items?:{id:string;difference:number}[] }
const money=(v:number)=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const qty=(v:number)=>Number(v||0).toLocaleString('pt-BR',{maximumFractionDigits: 6})
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
const dateLabel=(v:string|null)=>v?new Date(v+'T12:00:00').toLocaleDateString('pt-BR'):'—'
const movementLabels:Record<string,string>={purchase_receipt:'Entrada de compra',production_consumption:'Consumo na produção',production_output:'Entrada da produção',sale:'Venda',consignment_out:'Envio para consignação',consignment_return:'Retorno de consignação',adjustment_in:'Ajuste de entrada',adjustment_out:'Ajuste de saída',transfer_in:'Transferência recebida',transfer_out:'Transferência enviada',waste:'Perda / descarte',return:'Devolução de venda'}
const typeLabels:Record<string,string>={ingredient:'Insumo',packaging:'Embalagem',finished:'Produto acabado',other:'Outro'}

export default function StockModule(){
 const [companyId,setCompanyId]=useState('')
 const [role,setRole]=useState('')
 const [products,setProducts]=useState<Product[]>([])
 const [locations,setLocations]=useState<Location[]>([])
 const [balances,setBalances]=useState<Balance[]>([])
 const [movements,setMovements]=useState<Movement[]>([])
 const [counts,setCounts]=useState<Count[]>([])
 const [countItems,setCountItems]=useState<{inventory_count_id:string;difference:number}[]>([])
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [tab,setTab]=useState<'overview'|'movements'|'inventory'>('overview')
 const [search,setSearch]=useState('')
 const [locationFilter,setLocationFilter]=useState('all')
 const [movementTypeFilter,setMovementTypeFilter]=useState('all')
 const [movementStartDate,setMovementStartDate]=useState('')
 const [movementEndDate,setMovementEndDate]=useState('')
 const [showAdjustment,setShowAdjustment]=useState(false)
 const [showTransfer,setShowTransfer]=useState(false)
 const [transferSourceId,setTransferSourceId]=useState('')
 const [transferDestinationId,setTransferDestinationId]=useState('')
 const [transferProductId,setTransferProductId]=useState('')
 const [transferLotId,setTransferLotId]=useState('')
 const [transferQty,setTransferQty]=useState('1')
 const [transferNotes,setTransferNotes]=useState('')
 const [direction,setDirection]=useState<'in'|'out'>('in')
 const [productId,setProductId]=useState('')
 const [locationId,setLocationId]=useState('')
 const [lotId,setLotId]=useState('')
 const [lotCode,setLotCode]=useState('')
 const [manufactureDate,setManufactureDate]=useState('')
 const [expirationDate,setExpirationDate]=useState('')
 const [adjustQty,setAdjustQty]=useState('1')
 const [unitCost,setUnitCost]=useState('')
 const [reason,setReason]=useState('')
 const [countLocationId,setCountLocationId]=useState('')
 const [counted,setCounted]=useState<Record<string,string>>({})
 const [countNotes,setCountNotes]=useState('')

 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:userData,error:userError}=await supabase.auth.getUser()
  if(userError||!userData.user){setError('Não foi possível identificar o usuário conectado.');setLoading(false);return}
  const {data:member,error:memberError}=await supabase.from('company_members').select('company_id,role').eq('user_id',userData.user.id).eq('is_active',true).single()
  if(memberError||!member){setError('Empresa ativa não encontrada para este acesso.');setLoading(false);return}
  const company=member.company_id as string
  const [productRes,locationRes,balanceRes,movementRes,countRes,itemRes]=await Promise.all([
   supabase.from('products').select('id,code,name,product_type,minimum_stock,manages_expiration,average_cost,unit:measure_units(code)').eq('company_id',company).eq('is_active',true).order('name'),
   supabase.from('stock_locations').select('id,name,location_type').eq('company_id',company).eq('is_active',true).order('name'),
   supabase.from('stock_balances').select('lot_id,product_id,stock_location_id,lot_code,manufacture_date,expiration_date,initial_quantity,unit_cost,quantity_on_hand').eq('company_id',company),
   supabase.from('stock_movements').select('id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_at').eq('company_id',company).order('created_at',{ascending:false}).limit(500),
   supabase.from('stock_inventory_counts').select('id,count_code,stock_location_id,notes,counted_at').eq('company_id',company).order('counted_at',{ascending:false}).limit(30),
   supabase.from('stock_inventory_count_items').select('inventory_count_id,difference').eq('company_id',company),
  ])
  const firstError=productRes.error||locationRes.error||balanceRes.error||movementRes.error||countRes.error||itemRes.error
  if(firstError){setError(firstError.message);setLoading(false);return}
  setCompanyId(company);setRole(member.role||'')
  setProducts((productRes.data||[]) as unknown as Product[])
  setLocations((locationRes.data||[]) as Location[])
  setBalances((balanceRes.data||[]) as Balance[])
  setMovements((movementRes.data||[]) as Movement[])
  setCounts((countRes.data||[]) as Count[])
  setCountItems((itemRes.data||[]) as {inventory_count_id:string;difference:number}[])
  const ownLocations=(locationRes.data||[]).filter(l=>l.location_type!=='partner')
  if(!countLocationId&&ownLocations.length)setCountLocationId(ownLocations.find(l=>l.location_type==='own')?.id||ownLocations[0].id)
  if(ownLocations.length){const first=ownLocations.find(l=>l.location_type==='own')?.id||ownLocations[0].id;setTransferSourceId(old=>old||first);setTransferDestinationId(old=>old||ownLocations.find(l=>l.id!==first)?.id||'')}
  if(!locationId&&ownLocations.length)setLocationId(ownLocations.find(l=>l.location_type==='own')?.id||ownLocations[0].id)
  if(!productId&&productRes.data?.length)setProductId(productRes.data[0].id)
  if(!transferProductId&&productRes.data?.length)setTransferProductId(productRes.data[0].id)
  setLoading(false)
 },[countLocationId,locationId,productId,transferProductId])
 useEffect(()=>{void load()},[load])

 const productMap=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products])
 const locationMap=useMemo(()=>new Map(locations.map(l=>[l.id,l])),[locations])
 const ownLocations=locations.filter(l=>l.location_type!=='partner')
 const stockRows=useMemo(()=>products.map(product=>{
  const ownBalances=balances.filter(b=>b.product_id===product.id&&locationMap.get(b.stock_location_id)?.location_type!=='partner')
  return {product,quantity:ownBalances.reduce((s,b)=>s+Number(b.quantity_on_hand||0),0),value:ownBalances.reduce((s,b)=>s+Number(b.quantity_on_hand||0)*Number(b.unit_cost||0),0),lots:ownBalances.filter(b=>Number(b.quantity_on_hand)>0).length,locations:new Set(ownBalances.filter(b=>Number(b.quantity_on_hand)!==0).map(b=>b.stock_location_id))}
 }).sort((a,b)=>a.product.name.localeCompare(b.product.name)),[products,balances,locationMap])
 const ownStockRows=stockRows
 const totalValue=balances.filter(b=>locationMap.get(b.stock_location_id)?.location_type!=='partner').reduce((s,b)=>s+Number(b.quantity_on_hand||0)*Number(b.unit_cost||0),0)
 const lowRows=ownStockRows.filter(r=>Number(r.product.minimum_stock)>0&&r.quantity<=Number(r.product.minimum_stock))
 const todayDate=today()
 const inThirty=new Date();inThirty.setDate(inThirty.getDate()+30)
 const expiring=balances.filter(b=>Number(b.quantity_on_hand)>0&&b.expiration_date&&b.expiration_date>=todayDate&&b.expiration_date<=inThirty.toISOString().slice(0,10)&&locationMap.get(b.stock_location_id)?.location_type!=='partner')
 const expired=balances.filter(b=>Number(b.quantity_on_hand)>0&&b.expiration_date&&b.expiration_date<todayDate&&locationMap.get(b.stock_location_id)?.location_type!=='partner')
 const filteredRows=ownStockRows.map(r=>{const rows=balances.filter(b=>b.product_id===r.product.id&&locationMap.get(b.stock_location_id)?.location_type!=='partner'&&(locationFilter==='all'||b.stock_location_id===locationFilter));return {...r,quantity:rows.reduce((s,b)=>s+Number(b.quantity_on_hand||0),0),value:rows.reduce((s,b)=>s+Number(b.quantity_on_hand||0)*Number(b.unit_cost||0),0),lots:rows.filter(b=>Number(b.quantity_on_hand)>0).length}}).filter(r=>(locationFilter==='all'||balances.some(b=>b.product_id===r.product.id&&b.stock_location_id===locationFilter))&&[r.product.code,r.product.name,typeLabels[r.product.product_type]].join(' ').toLowerCase().includes(search.toLowerCase()))
 const movementRows=movements.filter(m=>{
  const movementDate=m.created_at.slice(0,10)
  return (locationFilter==='all'||m.stock_location_id===locationFilter)
   &&(movementTypeFilter==='all'||m.movement_type===movementTypeFilter)
   &&(!movementStartDate||movementDate>=movementStartDate)
   &&(!movementEndDate||movementDate<=movementEndDate)
   &&[productMap.get(m.product_id)?.name,productMap.get(m.product_id)?.code,movementLabels[m.movement_type],m.notes].join(' ').toLowerCase().includes(search.toLowerCase())
 })
 const selectedProduct=productMap.get(productId)
 const selectedLots=balances.filter(b=>b.product_id===productId&&b.stock_location_id===locationId&&Number(b.quantity_on_hand)>0)
 const countLots=balances.filter(b=>b.stock_location_id===countLocationId&&productMap.has(b.product_id))
 const transferLots=balances.filter(b=>b.product_id===transferProductId&&b.stock_location_id===transferSourceId&&Number(b.quantity_on_hand)>0)
 const selectedTransferLot=transferLots.find(b=>b.lot_id===transferLotId)
 const canManage=role==='admin'||role==='manager'

 function openAdjustment(){
  setError('');setNotice('');setDirection('in');setAdjustQty('1');setLotId('');setLotCode('');setManufactureDate(todayDate);setExpirationDate('');setUnitCost('');setReason('');setShowAdjustment(true)
 }
 async function saveAdjustment(event:FormEvent){
  event.preventDefault()
  if(!supabase||!companyId||!productId||!locationId||Number(adjustQty)<=0)return
  setSaving(true);setError('')
  const {error:rpcError}=await supabase.rpc('apply_stock_adjustment',{
   p_company_id:companyId,p_product_id:productId,p_stock_location_id:locationId,p_direction:direction,
   p_quantity:Number(adjustQty),p_reason:reason,p_lot_id:lotId||null,p_lot_code:direction==='in'&&!lotId?lotCode:null,
   p_manufacture_date:direction==='in'&&!lotId?(manufactureDate||null):null,
   p_expiration_date:direction==='in'&&!lotId?(expirationDate||null):null,
   p_unit_cost:unitCost===''?null:Number(unitCost),
  })
  setSaving(false)
  if(rpcError){setError(rpcError.message);return}
  setShowAdjustment(false);setNotice('Ajuste registrado. O histórico foi preservado e o saldo atualizado.');await load()
 }
 function openTransfer(){setError('');setNotice('');setTransferLotId('');setTransferQty('1');setTransferNotes('');setShowTransfer(true)}
 async function submitTransfer(event:FormEvent){
  event.preventDefault()
  if(!supabase||!companyId||!transferProductId||!transferSourceId||!transferDestinationId||!transferLotId||Number(transferQty)<=0)return
  setSaving(true);setError('')
  const {data,error:rpcError}=await supabase.rpc('transfer_stock',{
   p_company_id:companyId,p_product_id:transferProductId,p_source_location_id:transferSourceId,
   p_destination_location_id:transferDestinationId,p_lot_id:transferLotId,p_quantity:Number(transferQty),p_notes:transferNotes||null,
  })
  setSaving(false)
  if(rpcError){setError(rpcError.message);return}
  setShowTransfer(false);setNotice('Transferência '+(data?.transfer_code||'')+' registrada. Saldo e histórico atualizados nos dois locais.');await load()
 }
 async function submitCount(event:FormEvent){
  event.preventDefault()
  if(!supabase||!companyId||!countLocationId||!countLots.length)return
  setSaving(true);setError('')
  const payload=countLots.map(b=>({lot_id:b.lot_id,counted_quantity:Number(counted[b.lot_id]??b.quantity_on_hand)}))
  const {data,error:rpcError}=await supabase.rpc('apply_stock_inventory_count',{
   p_company_id:companyId,p_stock_location_id:countLocationId,p_counts:payload,p_notes:countNotes||null,
  })
  setSaving(false)
  if(rpcError){setError(rpcError.message);return}
  setNotice('Inventário '+(data?.count_code||'')+' concluído. '+Number(data?.adjustments_made||0)+' ajuste(s) aplicado(s).')
  await load();setCounted({})
 }

 const movementFiltered=movementRows.slice(0,250)
 const clearMovementFilters=()=>{setSearch('');setLocationFilter('all');setMovementTypeFilter('all');setMovementStartDate('');setMovementEndDate('')}
 return <div className="stock-module">
  <div className="welcome-row"><div><p className="eyebrow">CONTROLE • ESTOQUE E VALIDADE</p><h1>Estoque</h1><p className="muted">Acompanhe saldos, lotes, movimentações e inventários da operação.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
  <div className="stock-tabs"><button className={tab==='overview'?'active':''} onClick={()=>setTab('overview')}><Boxes size={15}/> Visão geral</button><button className={tab==='movements'?'active':''} onClick={()=>setTab('movements')}><ArrowDownRight size={15}/> Movimentações</button><button className={tab==='inventory'?'active':''} onClick={()=>setTab('inventory')}><ClipboardCheck size={15}/> Inventário</button></div>
  {notice&&<div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
  {error&&<div className="catalog-error"><AlertCircle size={16}/>{error}</div>}
  {loading?<div className="catalog-empty">Carregando estoque...</div>:<>
   {tab==='overview'&&<>
    <div className="stock-metrics">
     <article><span>Valor estimado em estoque</span><strong>{money(totalValue)}</strong><small>Saldo × custo do lote</small></article>
     <article><span>Produtos abaixo do mínimo</span><strong>{lowRows.length}</strong><small>Inclui itens sem saldo</small></article>
     <article><span>Lotes próximos do vencimento</span><strong>{expiring.length}</strong><small>Vencimento nos próximos 30 dias</small></article>
     <article><span>Lotes vencidos</span><strong>{expired.length}</strong><small>Exigem conferência imediata</small></article>
    </div>
    <div className="stock-alert-grid">
     <section className="stock-alert-card"><div><AlertCircle size={17}/><strong>Reposição necessária</strong></div>{lowRows.length?lowRows.slice(0,5).map(r=><p key={r.product.id}><span>{r.product.name}</span><b>{qty(r.quantity)} / mín. {qty(Number(r.product.minimum_stock))} {r.product.unit?.code||''}</b></p>):<small>Nenhum produto abaixo do estoque mínimo.</small>}</section>
     <section className="stock-alert-card expiry"><div><CalendarClock size={17}/><strong>Validade em atenção</strong></div>{[...expired,...expiring].slice(0,5).map(b=><p key={b.lot_id}><span>{productMap.get(b.product_id)?.name||'Produto'} • {b.lot_code}</span><b>{b.expiration_date&&dateLabel(b.expiration_date)} · {qty(b.quantity_on_hand)}</b></p>)}{!expired.length&&!expiring.length&&<small>Nenhum lote próximo do vencimento.</small>}</section>
    </div>
    <div className="catalog-toolbar"><div className="catalog-actions"><label className="catalog-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar produto ou código..."/></label><span className="select-wrap"><select value={locationFilter} onChange={e=>setLocationFilter(e.target.value)}><option value="all">Todos os locais</option>{ownLocations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></span></div>{canManage&&<div className="catalog-actions"><button className="secondary-button" onClick={openTransfer}><ArrowLeftRight size={15}/> Transferir estoque</button><button className="primary-button" onClick={openAdjustment}><Plus size={15}/> Ajustar estoque</button></div>}</div>
    <section className="catalog-table-card"><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto</th><th>Tipo</th><th>Saldo total</th><th>Estoque mínimo</th><th>Lotes ativos</th><th>Valor estimado</th><th>Status</th></tr></thead><tbody>{filteredRows.map(r=><tr key={r.product.id}><td><strong>{r.product.name}</strong><small>{r.product.code}</small></td><td>{typeLabels[r.product.product_type]||'Outro'}</td><td><strong>{qty(r.quantity)} {r.product.unit?.code||''}</strong></td><td>{qty(Number(r.product.minimum_stock))}</td><td>{r.lots}</td><td>{money(r.value)}</td><td><span className={r.quantity<=0?'status-inactive':r.quantity<=Number(r.product.minimum_stock)?'status-pending':'status-active'}>{r.quantity<=0?'Sem estoque':r.quantity<=Number(r.product.minimum_stock)?'Estoque baixo':'Normal'}</span></td></tr>)}</tbody></table></div>{!filteredRows.length&&<div className="catalog-empty">Nenhum produto encontrado.</div>}</section>
   </>}
   {tab==='movements'&&<>
    <div className="stock-movement-toolbar">
     <div className="stock-movement-filters">
      <label className="catalog-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar produto, código ou observação..."/></label>
      <span className="select-wrap"><select value={locationFilter} onChange={e=>setLocationFilter(e.target.value)}><option value="all">Todos os locais</option>{ownLocations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></span>
      <span className="select-wrap"><select value={movementTypeFilter} onChange={e=>setMovementTypeFilter(e.target.value)}><option value="all">Todos os tipos</option>{Object.entries(movementLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></span>
      <label className="stock-date-filter"><span>De</span><input type="date" value={movementStartDate} max={movementEndDate||undefined} onChange={e=>setMovementStartDate(e.target.value)}/></label>
      <label className="stock-date-filter"><span>Até</span><input type="date" value={movementEndDate} min={movementStartDate||undefined} onChange={e=>setMovementEndDate(e.target.value)}/></label>
      <button className="stock-clear-filters" onClick={clearMovementFilters}><X size={13}/> Limpar filtros</button>
     </div>
     {canManage&&<button className="primary-button" onClick={openAdjustment}><Plus size={15}/> Ajustar estoque</button>}
    </div>
    <div className="stock-filter-summary">Exibindo {movementFiltered.length} de {movementRows.length} movimentações{movementRows.length>250?' (limite de 250 registros)':''}.</div>
    <section className="catalog-table-card"><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Data / produto</th><th>Movimentação</th><th>Local</th><th>Lote</th><th>Quantidade</th><th>Custo</th><th>Observação</th></tr></thead><tbody>{movementFiltered.map(m=>{const p=productMap.get(m.product_id);const lot=balances.find(b=>b.lot_id===m.lot_id);return <tr key={m.id}><td><strong>{p?.name||'Produto'}</strong><small>{new Date(m.created_at).toLocaleString('pt-BR')}</small></td><td>{movementLabels[m.movement_type]||m.movement_type}</td><td>{locationMap.get(m.stock_location_id)?.name||'—'}</td><td>{lot?.lot_code||'—'}</td><td className={Number(m.quantity_delta)>=0?'stock-positive':'stock-negative'}>{Number(m.quantity_delta)>0?'+':''}{qty(Number(m.quantity_delta))} {p?.unit?.code||''}</td><td>{money(Number(m.unit_cost)*Math.abs(Number(m.quantity_delta)))}</td><td>{m.notes||'—'}</td></tr>})}</tbody></table></div>{!movementFiltered.length&&<div className="catalog-empty">Nenhuma movimentação encontrada.</div>}</section>
   </>}
   {tab==='inventory'&&<>
    <section className="stock-inventory-panel"><div className="stock-inventory-heading"><div><h2>Contagem física</h2><p>Informe a quantidade encontrada em cada lote. As diferenças serão registradas como movimentações, sem apagar o histórico.</p></div><span className="select-wrap"><select value={countLocationId} onChange={e=>{setCountLocationId(e.target.value);setCounted({})}}>{ownLocations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></span></div>
     {countLots.length?<form onSubmit={submitCount}><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto / lote</th><th>Saldo do sistema</th><th>Contagem física</th><th>Diferença</th></tr></thead><tbody>{countLots.map(b=>{const p=productMap.get(b.product_id);const actual=Number(counted[b.lot_id]??b.quantity_on_hand);const diff=actual-Number(b.quantity_on_hand);return <tr key={b.lot_id}><td><strong>{p?.name||'Produto'}</strong><small>{b.lot_code} · Validade: {dateLabel(b.expiration_date)}</small></td><td>{qty(Number(b.quantity_on_hand))} {p?.unit?.code||''}</td><td><input className="stock-count-input" type="number" min="0" step="0.0001" required value={counted[b.lot_id]??String(b.quantity_on_hand)} onChange={e=>setCounted(old=>({...old,[b.lot_id]:e.target.value}))}/></td><td className={diff===0?'':diff>0?'stock-positive':'stock-negative'}>{diff>0?'+':''}{qty(diff)}</td></tr>})}</tbody></table></div><div className="stock-count-footer"><label>Observações da contagem<input value={countNotes} onChange={e=>setCountNotes(e.target.value)} placeholder="Ex.: contagem de fechamento"/></label><button className="primary-button" disabled={saving}>{saving?'Aplicando...':'Concluir inventário'}</button></div></form>:<div className="catalog-empty">Não há lotes cadastrados neste local para contar. Faça uma entrada de estoque para iniciar o inventário.</div>}
    </section>
    <section className="catalog-table-card"><div className="sales-panel-heading"><div><h2>Inventários anteriores</h2><p>Histórico das contagens físicas concluídas</p></div></div><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Inventário</th><th>Local</th><th>Data</th><th>Itens contados</th><th>Diferenças</th></tr></thead><tbody>{counts.map(c=>{const rows=countItems.filter(i=>i.inventory_count_id===c.id);return <tr key={c.id}><td><strong>{c.count_code}</strong></td><td>{locationMap.get(c.stock_location_id)?.name||'—'}</td><td>{new Date(c.counted_at).toLocaleString('pt-BR')}</td><td>{rows.length}</td><td>{rows.filter(i=>Number(i.difference)!==0).length}</td></tr>})}</tbody></table></div>{!counts.length&&<div className="catalog-empty">Nenhum inventário concluído ainda.</div>}</section>
   </>}
  </>}
  {showTransfer&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setShowTransfer(false)}}><section className="confirm-modal stock-adjust-modal" role="dialog" aria-modal="true"><button className="modal-close" aria-label="Fechar" disabled={saving} onClick={()=>setShowTransfer(false)}><X size={18}/></button><div className="modal-warning-icon"><ArrowLeftRight size={21}/></div><p className="eyebrow">CONTROLE DE ESTOQUE</p><h2>Transferir estoque</h2><p className="modal-description">Transfere o saldo entre locais, mantendo o lote, a validade e o custo unitário. A operação gera as duas movimentações no histórico.</p><form onSubmit={submitTransfer} className="stock-adjust-form">
   <label>Produto *<select required value={transferProductId} onChange={e=>{setTransferProductId(e.target.value);setTransferLotId('')}}>{products.map(p=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label>
   <div className="stock-adjust-grid"><label>Origem *<select required value={transferSourceId} onChange={e=>{setTransferSourceId(e.target.value);setTransferLotId('')}}>{ownLocations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Destino *<select required value={transferDestinationId} onChange={e=>setTransferDestinationId(e.target.value)}><option value="">Selecione</option>{ownLocations.filter(l=>l.id!==transferSourceId).map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>
   <label>Lote de origem *<select required value={transferLotId} onChange={e=>{setTransferLotId(e.target.value);setTransferQty('1')}}><option value="">Selecione o lote</option>{transferLots.map(b=><option key={b.lot_id} value={b.lot_id}>{b.lot_code} · Saldo {qty(b.quantity_on_hand)} · Validade {dateLabel(b.expiration_date)}</option>)}</select></label>
   <div className="stock-adjust-grid"><label>Quantidade *<input required type="number" min="0.000001" max={selectedTransferLot?.quantity_on_hand||undefined} step="0.000001" value={transferQty} onChange={e=>setTransferQty(e.target.value)}/></label><label>Custo unitário<input readOnly value={selectedTransferLot?money(Number(selectedTransferLot.unit_cost)):'—'}/></label></div>
   <label>Observação<textarea rows={2} value={transferNotes} onChange={e=>setTransferNotes(e.target.value)} placeholder="Ex.: envio de material para produção"/></label>
   <div className="modal-actions"><button type="button" className="secondary-button" disabled={saving} onClick={()=>setShowTransfer(false)}>Cancelar</button><button className="primary-button" disabled={saving||!selectedTransferLot||Number(transferQty)<=0||Number(transferQty)>Number(selectedTransferLot?.quantity_on_hand||0)||transferSourceId===transferDestinationId}>{saving?'Transferindo...':'Confirmar transferência'}</button></div>
  </form></section></div>}
  {showAdjustment&&<div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setShowAdjustment(false)}}><section className="confirm-modal stock-adjust-modal" role="dialog" aria-modal="true"><button className="modal-close" aria-label="Fechar" disabled={saving} onClick={()=>setShowAdjustment(false)}><X size={18}/></button><div className="modal-warning-icon"><SlidersHorizontal size={21}/></div><p className="eyebrow">CONTROLE DE ESTOQUE</p><h2>Ajuste manual</h2><p className="modal-description">O ajuste cria uma nova movimentação no histórico. Não altera nem apaga registros anteriores.</p><form onSubmit={saveAdjustment} className="stock-adjust-form">
   <div className="stock-direction"><button type="button" className={direction==='in'?'selected':''} onClick={()=>{setDirection('in');setLotId('')}}><ArrowDownRight size={15}/> Entrada</button><button type="button" className={direction==='out'?'selected':''} onClick={()=>{setDirection('out');setLotId('')}}><ArrowUpRight size={15}/> Saída</button></div>
   <label>Produto *<select required value={productId} onChange={e=>{setProductId(e.target.value);setLotId('')}}>{products.map(p=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label>
   <label>Local de estoque *<select required value={locationId} onChange={e=>{setLocationId(e.target.value);setLotId('')}}>{ownLocations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
   {direction==='out'?<label>Lote para saída *<select required value={lotId} onChange={e=>setLotId(e.target.value)}><option value="">Selecione o lote</option>{selectedLots.map(b=><option key={b.lot_id} value={b.lot_id}>{b.lot_code} · Saldo {qty(b.quantity_on_hand)} · Validade {dateLabel(b.expiration_date)}</option>)}</select></label>:<label>Lote de entrada<select value={lotId} onChange={e=>setLotId(e.target.value)}><option value="">Criar novo lote</option>{balances.filter(b=>b.product_id===productId&&b.stock_location_id===locationId).map(b=><option key={b.lot_id} value={b.lot_id}>{b.lot_code} · Saldo {qty(b.quantity_on_hand)}</option>)}</select></label>}
   {direction==='in'&&!lotId&&<><label>Código do novo lote *<input required value={lotCode} onChange={e=>setLotCode(e.target.value)} placeholder="Ex.: AJ-001"/></label><div className="stock-adjust-grid"><label>Fabricação<input type="date" value={manufactureDate} onChange={e=>setManufactureDate(e.target.value)}/></label><label>Validade{selectedProduct?.manages_expiration?' *':''}<input type="date" min={manufactureDate||undefined} required={Boolean(selectedProduct?.manages_expiration)} value={expirationDate} onChange={e=>setExpirationDate(e.target.value)}/></label></div></>}
   <div className="stock-adjust-grid"><label>Quantidade *<input required type="number" min="0.000001" step="0.000001" value={adjustQty} onChange={e=>setAdjustQty(e.target.value)}/></label>{direction==='in'&&!lotId&&<label>Custo unitário<input type="number" min="0" step="0.000001" value={unitCost} onChange={e=>setUnitCost(e.target.value)} placeholder={money(Number(selectedProduct?.average_cost||0))}/></label>}</div>
   <label>Justificativa *<textarea required minLength={5} rows={2} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ex.: correção após conferência, avaria, perda..."/></label>
   <div className="modal-actions"><button type="button" className="secondary-button" disabled={saving} onClick={()=>setShowAdjustment(false)}>Cancelar</button><button className="primary-button" disabled={saving||Number(adjustQty)<=0}>{saving?'Salvando...':'Registrar ajuste'}</button></div>
  </form></section></div>}
  <p className="catalog-footnote">O saldo é calculado pelas movimentações registradas por lote. As saídas operacionais continuam consumindo lotes pela regra FEFO. Ajustes e inventários exigem perfil administrador ou gerente.</p>
 </div>
}
