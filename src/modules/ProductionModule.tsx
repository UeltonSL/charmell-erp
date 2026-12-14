import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, Check, ChevronDown, ClipboardList, Factory, PackageCheck, Plus, Search, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Product = { id: string; code: string; name: string; product_type: string; manages_expiration: boolean; unit?: { code: string } | null }
type Recipe = { id: string; product_id: string; version: number; yield_quantity: number; total_cost: number; unit_cost: number; is_current: boolean }
type RecipeItem = { id: string; recipe_id: string; ingredient_product_id: string; quantity: number; unit_cost_snapshot: number; line_order: number; quantity_required?: number; quantity_consumed?: number; actual_total_cost?: number }
type Location = { id: string; name: string; location_type: string }
type Balance = { product_id: string; stock_location_id: string; quantity_on_hand: number; unit_cost: number }
type Order = { id: string; recipe_id: string; product_id: string; source_stock_location_id: string; output_stock_location_id: string; batch_code: string; planned_quantity: number; produced_quantity: number | null; manufacture_date: string; expiration_date: string | null; status: string; total_cost: number; unit_cost: number; notes: string | null; created_at: string; completed_at: string | null }
const money = (value: number) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const qty = (value: number) => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 6 })
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') }
const statusLabel: Record<string,string> = { draft: 'Em aberto', completed: 'Concluída', cancelled: 'Cancelada' }

export default function ProductionModule() {
  const [products, setProducts] = useState<Product[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [balances, setBalances] = useState<Balance[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [recipeId, setRecipeId] = useState('')
  const [plannedQuantity, setPlannedQuantity] = useState('1')
  const [sourceLocationId, setSourceLocationId] = useState('')
  const [outputLocationId, setOutputLocationId] = useState('')
  const [manufactureDate, setManufactureDate] = useState(today())
  const [expirationDate, setExpirationDate] = useState('')
  const [batchCode, setBatchCode] = useState('')
  const [notes, setNotes] = useState('')
  const [completeOrderId, setCompleteOrderId] = useState('')
  const [producedQuantity, setProducedQuantity] = useState('1')
  const [expandedId, setExpandedId] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) { setError('Não foi possível identificar o usuário conectado.'); setLoading(false); return }
    const { data: membership, error: membershipError } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).single()
    if (membershipError || !membership) { setError('Não encontramos uma empresa ativa vinculada a este acesso.'); setLoading(false); return }
    const [productResult, recipeResult, recipeItemResult, locationResult, balanceResult, orderResult] = await Promise.all([
      supabase.from('products').select('id,code,name,product_type,manages_expiration,unit:measure_units(code)').eq('company_id',membership.company_id),
      supabase.from('recipes').select('id,product_id,version,yield_quantity,total_cost,unit_cost,is_current').eq('company_id',membership.company_id),
      supabase.from('recipe_items').select('id,recipe_id,ingredient_product_id,quantity,unit_cost_snapshot,line_order').eq('company_id',membership.company_id).order('line_order'),
      supabase.from('stock_locations').select('id,name,location_type').eq('company_id',membership.company_id).eq('is_active',true).in('location_type',['own','production']).order('name'),
      supabase.from('stock_balances').select('product_id,stock_location_id,quantity_on_hand,unit_cost').eq('company_id',membership.company_id),
      supabase.from('production_orders').select('id,recipe_id,product_id,source_stock_location_id,output_stock_location_id,batch_code,planned_quantity,produced_quantity,manufacture_date,expiration_date,status,total_cost,unit_cost,notes,created_at,completed_at').eq('company_id',membership.company_id).order('created_at',{ascending:false}),
    ])
    const firstError = productResult.error || recipeResult.error || recipeItemResult.error || locationResult.error || balanceResult.error || orderResult.error
    if (firstError) setError(firstError.message)
    else {
      setProducts((productResult.data || []) as unknown as Product[])
      setRecipes((recipeResult.data || []) as Recipe[])
      setRecipeItems((recipeItemResult.data || []) as RecipeItem[])
      setLocations((locationResult.data || []) as Location[])
      setBalances((balanceResult.data || []) as Balance[])
      setOrders((orderResult.data || []) as Order[])
      if (!sourceLocationId && locationResult.data?.length) setSourceLocationId(locationResult.data[0].id)
      if (!outputLocationId && locationResult.data?.length) setOutputLocationId(locationResult.data.find(x=>x.location_type==='own')?.id || locationResult.data[0].id)
    }
    setLoading(false)
  }, [sourceLocationId, outputLocationId])

  useEffect(() => { void load() }, [load])

  const productMap = useMemo(() => new Map(products.map(p=>[p.id,p])),[products])
  const recipeMap = useMemo(() => new Map(recipes.map(r=>[r.id,r])),[recipes])
  const locationMap = useMemo(() => new Map(locations.map(l=>[l.id,l])),[locations])
  const currentRecipes = recipes.filter(r=>r.is_current)
  const selectedRecipe = recipeMap.get(recipeId)
  const selectedProduct = selectedRecipe ? productMap.get(selectedRecipe.product_id) : undefined
  const selectedItems = recipeItems.filter(i=>i.recipe_id===recipeId).sort((a,b)=>a.line_order-b.line_order)
  const planned = Number(plannedQuantity || 0)
  const requirements = selectedRecipe ? Array.from(selectedItems.reduce((totals,item)=>{
    const current = totals.get(item.ingredient_product_id) || 0
    totals.set(item.ingredient_product_id,current+Number(item.quantity)*planned/Number(selectedRecipe.yield_quantity))
    return totals
  },new Map<string,number>()).entries()).map(([productId,required])=>({
    productId,
    required,
    product: productMap.get(productId),
    available: balances.filter(b=>b.product_id===productId && b.stock_location_id===sourceLocationId).reduce((sum,b)=>sum+Number(b.quantity_on_hand),0),
  })) : []
  const insufficientCount = requirements.filter(i=>i.required>i.available+0.00001).length
  const draftOrders = orders.filter(o=>o.status==='draft').length
  const completedOrders = orders.filter(o=>o.status==='completed').length
  const filteredOrders = orders.filter(o=>(statusFilter==='all'||o.status===statusFilter) && [o.batch_code,productMap.get(o.product_id)?.name,productMap.get(o.product_id)?.code].join(' ').toLowerCase().includes(search.toLowerCase()))

  function openNew() {
    setError(''); setNotice(''); setRecipeId(currentRecipes[0]?.id || '')
    setPlannedQuantity('1'); setManufactureDate(today()); setExpirationDate(''); setBatchCode(''); setNotes('')
    setShowForm(true)
  }

  async function createOrder(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !recipeId || !sourceLocationId || !outputLocationId || planned<=0) return
    setSaving(true); setError('')
    const { error: rpcError } = await supabase.rpc('create_production_order',{
      p_recipe_id:recipeId,p_planned_quantity:planned,p_source_stock_location_id:sourceLocationId,
      p_output_stock_location_id:outputLocationId,p_manufacture_date:manufactureDate,
      p_expiration_date:expirationDate || null,p_batch_code:batchCode || null,p_notes:notes || null,
    })
    setSaving(false)
    if (rpcError) { setError(rpcError.message); return }
    setShowForm(false); setNotice('Ordem de produção criada como rascunho. O estoque ainda não foi movimentado.')
    await load()
  }

  async function completeOrder(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !completeOrderId || Number(producedQuantity)<=0) return
    setSaving(true); setError('')
    const { error: rpcError } = await supabase.rpc('complete_production_order',{p_order_id:completeOrderId,p_produced_quantity:Number(producedQuantity)})
    setSaving(false)
    if (rpcError) { setError(rpcError.message); return }
    setCompleteOrderId(''); setNotice('Produção concluída. Os insumos foram consumidos e o lote acabado entrou no estoque.')
    await load()
  }

  async function cancelOrder(orderId: string) {
    if (!supabase) return
    setSaving(true); setError('')
    const { error: rpcError } = await supabase.rpc('cancel_production_order',{p_order_id:orderId})
    setSaving(false)
    if (rpcError) { setError(rpcError.message); return }
    setNotice('Ordem cancelada. Nenhum estoque foi movimentado.')
    await load()
  }

  function orderItems(orderId: string) { return recipeItems.filter(i=>i.recipe_id===orders.find(o=>o.id===orderId)?.recipe_id) }

  return <div className="production-module">
    <div className="welcome-row"><div><p className="eyebrow">PRODUÇÃO • CHARMELL GASTRONOMIA</p><h1>Produção</h1><p className="muted">Planeje lotes, acompanhe o consumo e dê entrada nos produtos acabados.</p></div></div>
    <div className="purchase-summary">
      <div><span>Ordens em aberto</span><strong>{draftOrders}</strong></div>
      <div><span>Produções concluídas</span><strong>{completedOrders}</strong></div>
      <div><span>Fichas técnicas ativas</span><strong>{currentRecipes.length}</strong></div>
      <div><span>Ordens registradas</span><strong>{orders.length}</strong></div>
    </div>
    <div className="catalog-toolbar">
      <div className="catalog-actions"><label className="catalog-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar produto ou lote..."/></label><span className="select-wrap"><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Todos os status</option><option value="draft">Em aberto</option><option value="completed">Concluídas</option><option value="cancelled">Canceladas</option></select><ChevronDown size={15}/></span></div>
      <button className="primary-button" onClick={openNew} disabled={!currentRecipes.length || locations.length<1}><Plus size={16}/> Nova ordem de produção</button>
    </div>
    {notice && <div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    {error && <div className="catalog-error">{error}</div>}
    {!currentRecipes.length && !loading && <div className="purchase-warning"><AlertCircle size={16}/>Cadastre ao menos uma ficha técnica atual para abrir uma ordem de produção.</div>}
    {locations.length<1 && !loading && <div className="purchase-warning"><AlertCircle size={16}/>Cadastre ou ative um local de estoque próprio/produção para movimentar os materiais.</div>}
    {showForm && <section className="catalog-form-card purchase-form-card">
      <div className="catalog-form-heading"><div><h2>Nova ordem de produção</h2><p>A ordem guarda a composição e os custos da ficha técnica selecionada.</p></div><button className="icon-button" onClick={()=>setShowForm(false)} aria-label="Fechar formulário"><X size={17}/></button></div>
      <form onSubmit={createOrder} className="catalog-form-grid">
        <label className="span-2">Produto / ficha técnica *<span className="select-wrap"><select required value={recipeId} onChange={e=>setRecipeId(e.target.value)}><option value="">Selecione</option>{currentRecipes.map(r=>{const p=productMap.get(r.product_id);return <option key={r.id} value={r.id}>{p?.code} — {p?.name} (v{r.version})</option>})}</select><ChevronDown size={15}/></span></label>
        <label>Quantidade planejada *<input required type="number" min="0.000001" step="0.000001" value={plannedQuantity} onChange={e=>setPlannedQuantity(e.target.value)}/><small className="recipe-field-help">Na unidade do produto acabado.</small></label>
        <label>Lote de produção<input value={batchCode} onChange={e=>setBatchCode(e.target.value)} placeholder="Gerado automaticamente se vazio"/></label>
        <label>Local de consumo dos insumos *<span className="select-wrap"><select required value={sourceLocationId} onChange={e=>setSourceLocationId(e.target.value)}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select><ChevronDown size={15}/></span></label>
        <label>Local de entrada do produto *<span className="select-wrap"><select required value={outputLocationId} onChange={e=>setOutputLocationId(e.target.value)}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select><ChevronDown size={15}/></span></label>
        <label>Data de fabricação *<input required type="date" value={manufactureDate} onChange={e=>setManufactureDate(e.target.value)}/></label>
        <label>Validade do lote{selectedProduct?.manages_expiration && ' *'}<input type="date" required={Boolean(selectedProduct?.manages_expiration)} min={manufactureDate} value={expirationDate} onChange={e=>setExpirationDate(e.target.value)}/></label>
        <label className="span-2">Observações<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Opcional"/></label>
        <div className="production-requirements span-2">
          <div className="production-requirements-head"><div><strong>Consumo previsto</strong><small>Calculado proporcionalmente à ficha técnica.</small></div><span>{selectedRecipe ? 'Rendimento base: '+qty(selectedRecipe.yield_quantity)+' '+(selectedProduct?.unit?.code||'') : 'Selecione uma ficha'}</span></div>
          {requirements.length ? requirements.map(item=><div className="production-requirement" key={item.productId}><span>{item.product?.name || 'Insumo'} <small>{item.product?.unit?.code || ''}</small></span><strong>{qty(item.required)}</strong><span className={item.available+0.00001>=item.required?'stock-ok':'stock-low'}>Disponível: {qty(item.available)}</span></div>) : <p className="catalog-footnote">Selecione uma ficha técnica para visualizar os materiais necessários.</p>}
          {insufficientCount>0 && <div className="purchase-warning"><AlertCircle size={15}/>{insufficientCount} item(ns) com estoque insuficiente no local escolhido. A ordem pode ser salva, mas não poderá ser concluída até a reposição ou transferência do estoque.</div>}
        </div>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving || !recipeId || planned<=0 || !sourceLocationId || !outputLocationId}>{saving?'Salvando...':'Salvar ordem'}</button></div>
      </form>
    </section>}
    <section className="catalog-table-card">
      {loading ? <div className="catalog-empty">Carregando ordens de produção...</div> : filteredOrders.length ? <div className="table-scroll"><table className="catalog-table production-table"><thead><tr><th>Lote / produto</th><th>Planejado</th><th>Produzido</th><th>Origem → destino</th><th>Data</th><th>Status</th><th>Ações</th></tr></thead><tbody>{filteredOrders.map(order=>{const p=productMap.get(order.product_id);return <tr key={order.id}>
        <td><strong>{p?.name || 'Produto'}</strong><small>{order.batch_code} • {p?.code || '—'}</small></td><td>{qty(order.planned_quantity)} {p?.unit?.code || ''}</td><td>{order.produced_quantity===null?'—':qty(order.produced_quantity)+' '+(p?.unit?.code||'')}</td>
        <td>{locationMap.get(order.source_stock_location_id)?.name || '—'} → {locationMap.get(order.output_stock_location_id)?.name || '—'}</td><td>{new Date(order.manufacture_date+'T12:00:00').toLocaleDateString('pt-BR')}</td>
        <td><span className={order.status==='completed'?'status-active':order.status==='cancelled'?'status-inactive':'status-pending'}>{statusLabel[order.status]}</span></td>
        <td><div className="table-actions">{order.status==='draft' && <><button title="Concluir produção" onClick={()=>{setCompleteOrderId(order.id);setProducedQuantity(String(order.planned_quantity));setError('')}}><PackageCheck size={15}/></button><button title="Cancelar ordem" onClick={()=>void cancelOrder(order.id)} disabled={saving}><X size={15}/></button></>}<button title="Ver materiais da ficha" onClick={()=>setExpandedId(expandedId===order.id?'':order.id)}><ClipboardList size={15}/></button></div></td>
      </tr>})}</tbody></table></div> : <div className="catalog-empty"><Factory size={25}/><strong>Nenhuma ordem de produção</strong><span>Crie uma ordem para planejar o consumo dos insumos e a fabricação de um lote.</span><button className="primary-button" onClick={openNew} disabled={!currentRecipes.length || !locations.length}><Plus size={15}/> Nova ordem</button></div>}
      {expandedId && <div className="recipe-detail-panel"><div className="recipe-detail-head"><strong>Materiais previstos na ordem</strong><button className="table-icon-button" onClick={()=>setExpandedId('')}><X size={15}/></button></div><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Insumo / embalagem</th><th>Quantidade prevista</th><th>Custo na ficha</th></tr></thead><tbody>{orderItems(expandedId).map(item=>{const order=orders.find(o=>o.id===expandedId);const p=productMap.get(item.ingredient_product_id);const required=order?Number(item.quantity)*Number(order.planned_quantity)/Number(recipeMap.get(order.recipe_id)?.yield_quantity||1):0;return <tr key={item.id}><td><strong>{p?.name||'Insumo'}</strong><small>{p?.code||'—'}</small></td><td>{qty(required)} {p?.unit?.code||''}</td><td>{money(Number(item.quantity)*Number(item.unit_cost_snapshot))}</td></tr>})}</tbody></table></div><p className="catalog-footnote">A ordem preserva a ficha técnica usada na abertura. O custo efetivo é calculado pelos lotes realmente consumidos ao concluir a produção.</p></div>}
    </section>
    {completeOrderId && <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setCompleteOrderId('')}}><section className="confirm-modal" role="dialog" aria-modal="true"><button className="modal-close" aria-label="Fechar" disabled={saving} onClick={()=>setCompleteOrderId('')}><X size={18}/></button><div className="modal-warning-icon"><PackageCheck size={22}/></div><p className="eyebrow">FINALIZAÇÃO DA PRODUÇÃO</p><h2>Concluir esta ordem?</h2><p className="modal-description">Ao confirmar, o sistema consumirá os insumos pelo critério FEFO (primeiro a vencer, primeiro a sair) e dará entrada no lote de produto acabado. Esta operação movimenta o estoque.</p><form onSubmit={completeOrder}><label className="confirm-label">Quantidade efetivamente produzida *<input type="number" min="0.000001" step="0.000001" required value={producedQuantity} onChange={e=>setProducedQuantity(e.target.value)}/></label><div className="modal-actions"><button type="button" className="secondary-button" disabled={saving} onClick={()=>setCompleteOrderId('')}>Voltar</button><button type="submit" className="primary-button" disabled={saving||Number(producedQuantity)<=0}>{saving?'Concluindo...':'Confirmar produção'}</button></div></form></section></div>}
    <p className="catalog-footnote">O salvamento da ordem não altera o estoque. A conclusão é atômica: todos os insumos são consumidos e o produto acabado é registrado em um novo lote, ou nenhuma movimentação é realizada se houver erro.</p>
  </div>
}
