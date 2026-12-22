import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, Check, ChevronDown, ClipboardList, Edit3, Package, Plus, Search, ShoppingCart, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Supplier = { id: string; name: string; trade_name: string | null }
type Product = { id: string; code: string; name: string; product_type: string; unit_id: string; manages_expiration: boolean; purchase_unit_label: string | null; purchase_unit_factor: number; unit?: { code: string } | null }
type Location = { id: string; name: string; location_type: string }
type PurchaseItem = { id?: string; product_id: string; product_search: string; quantity: string; unit_cost: string; purchase_unit_label: string; purchase_unit_factor: string; factor_unit_code: string; package_unit_cost: string; lot_code: string; manufacture_date: string; expiration_date: string; notes: string }
type Purchase = { id: string; document_number: string | null; purchased_at: string; status: string; total_amount: number; notes: string | null; supplier?: { name: string; trade_name: string | null } | null; item_count?: number }
const emptyItem = (): PurchaseItem => ({ product_id: '', product_search: '', quantity: '1', unit_cost: '0', purchase_unit_label: 'Unidade', purchase_unit_factor: '1', factor_unit_code: '', package_unit_cost: '0', lot_code: '', manufacture_date: '', expiration_date: '', notes: '' })
const money = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dateToday = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') }
const statusLabel: Record<string,string> = { draft: 'Rascunho', received: 'Recebida', cancelled: 'Cancelada' }
const productTypeLabel: Record<string,string> = { ingredient: 'Ingrediente', packaging: 'Embalagem', durable: 'Duráveis' }

export default function PurchasesModule() {
  const [companyId, setCompanyId] = useState('')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [supplierSearch, setSupplierSearch] = useState('')
  const [locationId, setLocationId] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [purchasedAt, setPurchasedAt] = useState(dateToday())
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<PurchaseItem[]>([emptyItem()])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [receivingId, setReceivingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) { setError('Não foi possível identificar o usuário conectado.'); setLoading(false); return }
    const { data: membership, error: memberError } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).single()
    if (memberError || !membership) { setError('Não encontramos uma empresa ativa vinculada a este acesso.'); setLoading(false); return }
    const company = membership.company_id as string
    setCompanyId(company)
    const [supplierRes, productRes, locationRes, purchaseRes, itemRes] = await Promise.all([
      supabase.from('suppliers').select('id,name,trade_name').eq('company_id', company).eq('is_active', true).order('trade_name'),
      supabase.from('products').select('id,code,name,product_type,unit_id,manages_expiration,purchase_unit_label,purchase_unit_factor,unit:measure_units(code)').eq('company_id', company).eq('is_active', true).in('product_type', ['ingredient','packaging','durable']).order('name'),
      supabase.from('stock_locations').select('id,name,location_type').eq('company_id', company).eq('is_active', true).in('location_type', ['own','production','quarantine','durable']).order('name'),
      supabase.from('purchase_orders').select('id,document_number,purchased_at,status,total_amount,notes,supplier:suppliers(name,trade_name)').eq('company_id', company).order('purchased_at', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('purchase_items').select('purchase_id,id').eq('company_id', company),
    ])
    const firstError = supplierRes.error || productRes.error || locationRes.error || purchaseRes.error || itemRes.error
    if (firstError) setError(firstError.message)
    else {
      setSuppliers((supplierRes.data || []) as unknown as Supplier[])
      setProducts((productRes.data || []) as unknown as Product[])
      setLocations((locationRes.data || []) as Location[])
      const counts = new Map<string,number>()
      ;(itemRes.data || []).forEach((item: { purchase_id: string }) => counts.set(item.purchase_id, (counts.get(item.purchase_id) || 0) + 1))
      setPurchases(((purchaseRes.data || []) as unknown as Purchase[]).map(p => ({ ...p, item_count: counts.get(p.id) || 0 })))
      if (!locationId && locationRes.data?.length) setLocationId(locationRes.data.find(l => l.location_type === 'own')?.id || locationRes.data[0].id)
    }
    setLoading(false)
  }, [locationId])

  useEffect(() => { void load() }, [load])

  const filtered = useMemo(() => purchases.filter(p => [p.document_number || '', p.supplier?.trade_name || '', p.supplier?.name || '', statusLabel[p.status] || p.status].join(' ').toLowerCase().includes(search.toLowerCase())), [purchases, search])
  const total = items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity || 0)) * Math.max(0, Number(item.package_unit_cost || 0)), 0)

  function resetForm() {
    setEditingId(''); setSupplierId(''); setSupplierSearch(''); setLocationId(locations.find(l => l.location_type === 'own')?.id || ''); setDocumentNumber(''); setPurchasedAt(dateToday()); setNotes(''); setItems([emptyItem()]); setShowForm(false)
  }
  function newPurchase() {
    setError(''); setNotice(''); setEditingId(''); setSupplierId(''); setSupplierSearch(''); setLocationId(locations.find(l => l.location_type === 'own')?.id || ''); setDocumentNumber(''); setPurchasedAt(dateToday()); setNotes(''); setItems([emptyItem()]); setShowForm(true)
  }
  async function editPurchase(purchase: Purchase) {
    if (!supabase || purchase.status !== 'draft') return
    setError(''); setNotice(''); setEditingId(purchase.id); setSupplierId(''); setSupplierSearch('')
    const { data: header, error: headerError } = await supabase.from('purchase_orders').select('supplier_id,stock_location_id,document_number,purchased_at,notes').eq('id', purchase.id).single()
    const { data: lines, error: linesError } = await supabase.from('purchase_items').select('id,product_id,quantity,unit_cost,purchase_quantity,purchase_unit_label,purchase_unit_factor,package_unit_cost,lot_code,manufacture_date,expiration_date,notes').eq('purchase_id', purchase.id).order('created_at')
    if (headerError || linesError || !header) { setError(headerError?.message || linesError?.message || 'Não foi possível abrir o rascunho.'); return }
    setSupplierId(header.supplier_id); const currentSupplier = suppliers.find(s => s.id === header.supplier_id); setSupplierSearch(currentSupplier ? `${currentSupplier.trade_name?.trim() || currentSupplier.name}${currentSupplier.trade_name?.trim() && currentSupplier.trade_name.trim() !== currentSupplier.name ? ` — ${currentSupplier.name}` : ''}` : ''); setLocationId(header.stock_location_id); setDocumentNumber(header.document_number || ''); setPurchasedAt(header.purchased_at); setNotes(header.notes || '')
    setItems((lines || []).map(line => ({ id: line.id, product_id: line.product_id, product_search: (() => { const p = products.find(x => x.id === line.product_id); return p ? `${p.code} — ${p.name} (${productTypeLabel[p.product_type]})` : '' })(), quantity: String(line.purchase_quantity ?? line.quantity), unit_cost: String(line.unit_cost), purchase_unit_label: line.purchase_unit_label || products.find(p => p.id === line.product_id)?.unit?.code || 'Unidade', purchase_unit_factor: String(line.purchase_unit_factor ?? 1), factor_unit_code: products.find(p => p.id === line.product_id)?.unit?.code || '', package_unit_cost: String(line.package_unit_cost ?? Number(line.unit_cost) * Number(line.purchase_unit_factor ?? 1)), lot_code: line.lot_code || '', manufacture_date: line.manufacture_date || '', expiration_date: line.expiration_date || '', notes: line.notes || '' })))
    setShowForm(true)
  }
  function updateItem(index: number, patch: Partial<PurchaseItem>) { setItems(current => current.map((item, i) => i === index ? { ...item, ...patch } : item)) }

  async function savePurchase(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !companyId) return
    if (!items.length || items.some(item => !item.product_id || Number(item.quantity) <= 0 || Number(item.purchase_unit_factor) <= 0 || Number(item.package_unit_cost) < 0 || !item.purchase_unit_label.trim())) { setError('Confira os itens: produto, quantidade maior que zero e custo válido são obrigatórios.'); return }
    for (const item of items) {
      const product = products.find(p => p.id === item.product_id)
      if (product?.manages_expiration && !item.expiration_date) { setError('Informe a validade de todos os itens que possuem controle de validade.'); return }
    }
    setSaving(true); setError('')
    const defaultLocationId = locations.find(l => l.location_type === 'own')?.id || locationId
    const missingDestination = items.some(item => { const product = products.find(p => p.id === item.product_id); const destinationType = product?.product_type === 'durable' ? 'durable' : 'own'; return !locations.some(l => l.location_type === destinationType) })
    if (missingDestination || !defaultLocationId) { setError('Não encontramos o estoque de destino necessário para um ou mais itens. Confira os locais de estoque.'); return }
    const headerPayload = { company_id: companyId, supplier_id: supplierId, stock_location_id: defaultLocationId, document_number: documentNumber.trim() || null, purchased_at: purchasedAt, notes: notes.trim() || null }
    let purchaseId = editingId
    if (editingId) {
      const { error: updateError } = await supabase.from('purchase_orders').update(headerPayload).eq('id', editingId).eq('company_id', companyId).eq('status', 'draft')
      if (updateError) { setSaving(false); setError(updateError.message); return }
      const { error: deleteError } = await supabase.from('purchase_items').delete().eq('purchase_id', editingId).eq('company_id', companyId)
      if (deleteError) { setSaving(false); setError('Não foi possível substituir os itens do rascunho. ' + deleteError.message); return }
    } else {
      const { data, error: insertError } = await supabase.from('purchase_orders').insert(headerPayload).select('id').single()
      if (insertError || !data) { setSaving(false); setError(insertError?.message || 'Não foi possível criar a compra.'); return }
      purchaseId = data.id
      setEditingId(purchaseId)
    }
    const itemPayload = items.map(item => { const factor = Number(item.purchase_unit_factor); const product = products.find(p => p.id === item.product_id); const destinationType = product?.product_type === 'durable' ? 'durable' : 'own'; const destination = locations.find(l => l.location_type === destinationType); return ({ company_id: companyId, purchase_id: purchaseId, product_id: item.product_id, stock_location_id: destination?.id, quantity: Number(item.quantity) * factor, unit_cost: Number(item.package_unit_cost) / factor, purchase_quantity: Number(item.quantity), purchase_unit_label: item.purchase_unit_label.trim(), purchase_unit_factor: factor, package_unit_cost: Number(item.package_unit_cost), lot_code: item.lot_code.trim() || null, manufacture_date: item.manufacture_date || null, expiration_date: item.expiration_date || null, notes: item.notes.trim() || null }) })
    const { error: itemsError } = await supabase.from('purchase_items').insert(itemPayload)
    setSaving(false)
    if (itemsError) { setError('A compra foi criada, mas houve falha ao gravar os itens. Abra o rascunho e tente salvar novamente. ' + itemsError.message); await load(); return }
    setNotice(editingId ? 'Rascunho atualizado com sucesso.' : 'Compra salva como rascunho. O estoque ainda não foi alterado.')
    setShowForm(false); setEditingId(''); await load()
  }

  async function receivePurchase(purchase: Purchase) {
    if (!supabase || purchase.status !== 'draft') return
    const ok = window.confirm('Confirmar o recebimento desta compra? Isso lançará os itens no estoque e atualizará o custo médio. Esta ação não poderá ser desfeita.')
    if (!ok) return
    setReceivingId(purchase.id); setError(''); setNotice('')
    const { error: receiveError } = await supabase.rpc('receive_purchase', { p_purchase_id: purchase.id })
    setReceivingId('')
    if (receiveError) { setError(receiveError.message || 'Não foi possível receber a compra.'); return }
    setNotice('Compra recebida. Os lotes e as entradas de estoque foram registrados e o custo médio foi atualizado.')
    await load()
  }

  return <div className="purchases-module">
    <div className="welcome-row"><div><p className="eyebrow">SUPRIMENTOS • ENTRADAS</p><h1>Compras</h1><p className="muted">Registre aquisições, acompanhe rascunhos e dê entrada no estoque após conferir o recebimento.</p></div></div>
    <div className="purchase-summary">
      <div><span>Compras registradas</span><strong>{purchases.length}</strong></div>
      <div><span>Em rascunho</span><strong>{purchases.filter(p => p.status === 'draft').length}</strong></div>
      <div><span>Recebidas</span><strong>{purchases.filter(p => p.status === 'received').length}</strong></div>
      <div><span>Total recebido</span><strong>{money(purchases.filter(p => p.status === 'received').reduce((s,p) => s + Number(p.total_amount || 0),0))}</strong></div>
    </div>
    <div className="catalog-toolbar">
      <div className="purchase-list-title"><ShoppingCart size={17}/><strong>Histórico de compras</strong></div>
      <div className="catalog-actions"><label className="catalog-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar compra ou fornecedor..."/></label><button className="primary-button" onClick={newPurchase} disabled={!suppliers.length || !products.length || !locations.length}><Plus size={16}/> Nova compra</button></div>
    </div>
    {!suppliers.length && !loading && <div className="purchase-warning"><AlertCircle size={17}/> Cadastre pelo menos um fornecedor no módulo Produtos antes de registrar uma compra.</div>}
    {!products.length && !loading && <div className="purchase-warning"><Package size={17}/> Cadastre ingredientes, embalagens ou duráveis antes de lançar compras.</div>}
    {error && <div className="catalog-error">{error}</div>}
    {notice && <div className="catalog-notice"><Check size={16}/>{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    {showForm && <section className="catalog-form-card purchase-form-card">
      <div className="catalog-form-heading"><div><h2>{editingId ? 'Editar rascunho' : 'Nova compra'}</h2><p>Informe os dados da compra e inclua os itens adquiridos.</p></div><button className="icon-button" onClick={resetForm} aria-label="Fechar formulário"><X size={17}/></button></div>
      <form onSubmit={savePurchase}>
        <div className="catalog-form-grid">
          <label>Fornecedor *<input required list="purchase-suppliers-list" value={supplierSearch} placeholder="Digite para buscar fornecedor..." onChange={e => { const value = e.target.value; setSupplierSearch(value); const match = suppliers.find(s => (s.trade_name?.trim() || s.name) === value || `${s.trade_name?.trim() || s.name}${s.trade_name?.trim() && s.trade_name.trim() !== s.name ? ` — ${s.name}` : ''}` === value); setSupplierId(match?.id || '') }}/><datalist id="purchase-suppliers-list">{suppliers.map(s => <option key={s.id} value={`${s.trade_name?.trim() || s.name}${s.trade_name?.trim() && s.trade_name.trim() !== s.name ? ` — ${s.name}` : ''}`}/>)}</datalist></label>
          <label>Destino dos itens<input readOnly value="Automático conforme o tipo cadastrado"/><small>Ingredientes e embalagens → Estoque principal. Duráveis → Duráveis.</small></label>
          <label>Nº documento / nota<input value={documentNumber} onChange={e => setDocumentNumber(e.target.value)} placeholder="Opcional"/></label>
          <label>Data da compra *<input type="date" required value={purchasedAt} onChange={e => setPurchasedAt(e.target.value)}/></label>
          <label className="span-2">Observações<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)}/></label>
        </div>
        <div className="purchase-items-heading"><div><h3>Itens da compra</h3><p>O destino de cada item é definido automaticamente pelo tipo cadastrado no produto.</p></div><button type="button" className="secondary-button" onClick={() => setItems(current => [...current, emptyItem()])}><Plus size={14}/> Adicionar item</button></div>
        <div className="purchase-items-list">{items.map((item,index) => {
          const product = products.find(p => p.id === item.product_id)
          const lineTotal = Number(item.quantity || 0) * Number(item.package_unit_cost || 0)
          return <div className="purchase-item-card" key={item.id || index}>
            <div className="purchase-item-top"><strong>Item {index+1}</strong><button type="button" className="table-icon-button" disabled={items.length === 1} onClick={() => setItems(current => current.filter((_,i) => i !== index))} aria-label="Remover item"><X size={15}/></button></div>
            <div className="catalog-form-grid">
              <label className="span-2">Produto / insumo *<input required list={`purchase-products-list-${index}`} value={item.product_search} placeholder="Digite o nome ou código do insumo..." onChange={e => { const value = e.target.value; const selected = products.find(p => `${p.code} — ${p.name} (${productTypeLabel[p.product_type]})` === value); updateItem(index, selected ? {product_id:selected.id, product_search:value, purchase_unit_label:selected.purchase_unit_label || 'Unidade', purchase_unit_factor:String(selected.purchase_unit_factor || 1), factor_unit_code:selected.unit?.code || '', package_unit_cost:'0'} : {product_id:'', product_search:value}) }}/><datalist id={`purchase-products-list-${index}`}>{products.map(p => <option key={p.id} value={`${p.code} — ${p.name} (${productTypeLabel[p.product_type]})`}/>)}</datalist></label>
              <label>Quantidade de embalagens *<input required type="number" min="0.001" step="0.001" value={item.quantity} onChange={e => updateItem(index,{quantity:e.target.value})}/></label>
              <label>Tipo de embalagem *<input required maxLength={40} value={item.purchase_unit_label} onChange={e => updateItem(index,{purchase_unit_label:e.target.value})} placeholder="Ex.: Garrafa, pacote, lata"/></label>
              <label>Conteúdo por embalagem ({item.factor_unit_code || product?.unit?.code || 'unidade'}) *<input required type="number" min="0.001" step="0.001" value={item.purchase_unit_factor} onChange={e => updateItem(index,{purchase_unit_factor:e.target.value})}/></label>
              <label>Custo por embalagem (R$) *<input required type="number" min="0" step="0.01" value={item.package_unit_cost} onChange={e => updateItem(index,{package_unit_cost:e.target.value})}/></label>
              {product?.manages_expiration && <label>Data de validade *<input required type="date" value={item.expiration_date} onChange={e => updateItem(index,{expiration_date:e.target.value})}/></label>}
              <label>Código do lote<input value={item.lot_code} onChange={e => updateItem(index,{lot_code:e.target.value})} placeholder="Opcional"/></label>
              <label>Fabricação<input type="date" value={item.manufacture_date} onChange={e => updateItem(index,{manufacture_date:e.target.value})}/></label>
              {!product?.manages_expiration && <label>Validade<input type="date" value={item.expiration_date} onChange={e => updateItem(index,{expiration_date:e.target.value})}/></label>}
              <label className="span-2">Observação do item<input value={item.notes} onChange={e => updateItem(index,{notes:e.target.value})}/></label>
            </div>
            <div className="purchase-line-total"><span>Destino: {locations.find(l => l.location_type === (product?.product_type === 'durable' ? 'durable' : 'own'))?.name || '—'} · Entrada: {(Number(item.quantity || 0) * Number(item.purchase_unit_factor || 0)).toLocaleString('pt-BR',{maximumFractionDigits: 3})} {product?.unit?.code || ''} · Custo por {product?.unit?.code || 'unidade'}: {money(Number(item.package_unit_cost || 0) / Math.max(Number(item.purchase_unit_factor || 1),0.0001))}</span><strong>Total: {money(lineTotal)}</strong></div>
          </div>
        })}</div>
        <div className="purchase-grand-total"><span>Total estimado da compra</span><strong>{money(total)}</strong></div>
        <div className="purchase-form-note"><AlertCircle size={15}/> Salvar cria um rascunho. O estoque só muda após o recebimento. O contas a pagar será integrado no módulo Financeiro.</div>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={resetForm}>Cancelar</button><button className="primary-button" disabled={saving || !supplierId || !locationId}>{saving ? 'Salvando...' : 'Salvar rascunho'}</button></div>
      </form>
    </section>}
    <section className="catalog-table-card">
      {loading ? <div className="catalog-empty">Carregando compras...</div> : filtered.length ? <div className="table-scroll"><table className="catalog-table purchase-table"><thead><tr><th>Compra</th><th>Fornecedor</th><th>Data</th><th>Itens</th><th>Total</th><th>Status</th><th>Ações</th></tr></thead><tbody>{filtered.map(p => <tr key={p.id}><td><strong>{p.document_number || 'Sem documento'}</strong><small>{p.id.slice(0,8).toUpperCase()}</small></td><td>{p.supplier?.trade_name?.trim() || p.supplier?.name || '—'}</td><td>{new Date(p.purchased_at + 'T00:00:00').toLocaleDateString('pt-BR')}</td><td>{p.item_count || 0}</td><td>{money(Number(p.total_amount || 0))}</td><td><span className={p.status === 'received' ? 'status-active' : 'status-inactive'}>{statusLabel[p.status] || p.status}</span></td><td><div className="table-actions">{p.status === 'draft' && <><button onClick={() => void editPurchase(p)} title="Editar rascunho"><Edit3 size={15}/></button><button disabled={receivingId === p.id} onClick={() => void receivePurchase(p)} title="Confirmar recebimento">{receivingId === p.id ? <span className="mini-spinner"/> : <Check size={15}/>}</button></>}</div></td></tr>)}</tbody></table></div> : <div className="catalog-empty"><ClipboardList size={25}/><strong>Nenhuma compra registrada</strong><span>Quando você registrar uma compra, ela aparecerá aqui com fornecedor, itens, valor e situação.</span><button className="primary-button" onClick={newPurchase} disabled={!suppliers.length || !products.length || !locations.length}><Plus size={15}/> Registrar primeira compra</button></div>}
    </section>
    <p className="catalog-footnote">O recebimento converte as embalagens para a unidade de estoque, gera lotes e movimentações e atualiza o custo médio ponderado. Compras recebidas ficam bloqueadas para edição, preservando o histórico.</p>
  </div>
}
