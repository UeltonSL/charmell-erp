import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Check, ChevronDown, Edit3, Package, Plus, Search, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Tab = 'products' | 'suppliers'
type Supplier = { id: string; name: string; trade_name: string | null; tax_id: string | null; contact_name: string | null; email: string | null; phone: string | null; postal_code: string | null; address: string | null; city: string | null; state: string | null; notes: string | null; is_active: boolean }
type Product = { id: string; code: string; name: string; description: string | null; product_type: string; category_id: string | null; unit_id: string; sale_price: number; minimum_stock: number; manages_lot: boolean; manages_expiration: boolean; is_active: boolean; average_cost: number; purchase_unit_label: string | null; purchase_unit_factor: number; category?: { name: string } | null; unit?: { code: string } | null }
type Option = { id: string; name: string; code?: string; category_type?: string }

const emptySupplier = { name: '', trade_name: '', tax_id: '', contact_name: '', email: '', phone: '', postal_code: '', address: '', city: '', state: '', notes: '' }
const emptyProduct = { code: '', name: '', description: '', product_type: 'ingredient', category_id: '', unit_id: '', sale_price: '', minimum_stock: '0', manages_lot: true, manages_expiration: false, purchase_unit_label: 'Unidade', purchase_unit_factor: '1' }
const money = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const typeLabel: Record<string, string> = { finished: 'Produto acabado', ingredient: 'Ingrediente', packaging: 'Embalagem', other: 'Outro material' }
const productCodePrefix: Record<string, string> = { ingredient: 'ING', packaging: 'EMB', finished: 'PA', other: 'MAT' }
const isLengthUnit = (code?: string | null) => code === 'M' || code === 'CM'
const convertLength = (value: number, fromCode: string, toCode: string) => {
  if (fromCode === toCode) return value
  if (fromCode === 'M' && toCode === 'CM') return value * 100
  if (fromCode === 'CM' && toCode === 'M') return value / 100
  return value
}
function nextProductCode(productType: string, codes: string[]) {
  const prefix = productCodePrefix[productType] || 'PRD'
  const used = new Set(codes.map(code => code.toUpperCase()))
  let sequence = 1
  while (used.has(`${prefix}-${String(sequence).padStart(4, '0')}`)) sequence++
  return `${prefix}-${String(sequence).padStart(4, '0')}`
}

function CatalogModule({ mode }: { mode: Tab }) {
  const tab = mode
  const [companyId, setCompanyId] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [units, setUnits] = useState<Option[]>([])
  const [categories, setCategories] = useState<Option[]>([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [supplierForm, setSupplierForm] = useState(emptySupplier)
  const [productForm, setProductForm] = useState(emptyProduct)
  const [purchaseFactorUnitCode, setPurchaseFactorUnitCode] = useState('UN')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError('')
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) { setError('Não foi possível identificar o usuário conectado.'); setLoading(false); return }
    const { data: membership, error: membershipError } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).single()
    if (membershipError || !membership) { setError('Não encontramos uma empresa ativa vinculada a este acesso.'); setLoading(false); return }
    setCompanyId(membership.company_id)
    const [productResult, supplierResult, unitResult, categoryResult] = await Promise.all([
      supabase.from('products').select('id,code,name,description,product_type,category_id,unit_id,sale_price,minimum_stock,manages_lot,manages_expiration,is_active,average_cost,purchase_unit_label,purchase_unit_factor,category:categories(name),unit:measure_units(code)').eq('company_id', membership.company_id).order('name'),
      supabase.from('suppliers').select('id,name,trade_name,tax_id,contact_name,email,phone,postal_code,address,city,state,notes,is_active').eq('company_id', membership.company_id).order('name'),
      supabase.from('measure_units').select('id,code,name').eq('company_id', membership.company_id).eq('is_active', true).order('code'),
      supabase.from('categories').select('id,name,category_type').eq('company_id', membership.company_id).eq('is_active', true).order('name'),
    ])
    const firstError = productResult.error || supplierResult.error || unitResult.error || categoryResult.error
    if (firstError) setError(firstError.message)
    else {
      setProducts((productResult.data || []) as unknown as Product[])
      setSuppliers((supplierResult.data || []) as Supplier[])
      setUnits((unitResult.data || []) as Option[])
      setCategories((categoryResult.data || []) as Option[])
    }
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const filteredProducts = useMemo(() => products.filter(p => [p.name, p.code, typeLabel[p.product_type]].join(' ').toLowerCase().includes(search.toLowerCase())), [products, search])
  const filteredSuppliers = useMemo(() => suppliers.filter(s => [s.name, s.trade_name, s.tax_id, s.phone].join(' ').toLowerCase().includes(search.toLowerCase())), [suppliers, search])
  const availableCategories = categories.filter(c => productForm.product_type === 'finished' ? c.category_type === 'product' : c.category_type === 'ingredient')

  function startNew() {
    setEditingId('')
    setError('')
    setNotice('')
    if (tab === 'products') { const defaultUnit = units.find(u => u.code === 'UN') || units[0]; setProductForm({ ...emptyProduct, code: nextProductCode('ingredient', products.map(p => p.code)), unit_id: defaultUnit?.id || '' }); setPurchaseFactorUnitCode(defaultUnit?.code || 'UN') }
    else setSupplierForm(emptySupplier)
    setShowForm(true)
  }

  function editSupplier(item: Supplier) {
    setEditingId(item.id)
    setSupplierForm({ name: item.name, trade_name: item.trade_name || '', tax_id: item.tax_id || '', contact_name: item.contact_name || '', email: item.email || '', phone: item.phone || '', postal_code: item.postal_code || '', address: item.address || '', city: item.city || '', state: item.state || '', notes: item.notes || '' })
    setShowForm(true)
    setError('')
    setNotice('')
  }

  function editProduct(item: Product) {
    setEditingId(item.id)
    setProductForm({ code: item.code, name: item.name, description: item.description || '', product_type: item.product_type, category_id: item.category_id || '', unit_id: item.unit_id, sale_price: String(item.sale_price ?? 0), minimum_stock: String(item.minimum_stock ?? 0), manages_lot: item.manages_lot, manages_expiration: item.manages_expiration, purchase_unit_label: item.purchase_unit_label || 'Unidade', purchase_unit_factor: String(item.purchase_unit_factor || 1) })
    setPurchaseFactorUnitCode(item.unit?.code || 'UN')
    setShowForm(true)
    setError('')
    setNotice('')
  }

  async function saveSupplier(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !companyId) return
    setSaving(true); setError('')
    const payload = { company_id: companyId, ...supplierForm, trade_name: supplierForm.trade_name.trim() || supplierForm.name.trim(), tax_id: supplierForm.tax_id || null, contact_name: supplierForm.contact_name || null, email: supplierForm.email || null, phone: supplierForm.phone || null, postal_code: supplierForm.postal_code || null, address: supplierForm.address || null, city: supplierForm.city || null, state: supplierForm.state.toUpperCase() || null, notes: supplierForm.notes || null }
    const result = editingId ? await supabase.from('suppliers').update(payload).eq('id', editingId).eq('company_id', companyId) : await supabase.from('suppliers').insert(payload)
    setSaving(false)
    if (result.error) { setError(result.error.message); return }
    setShowForm(false); setNotice(editingId ? 'Fornecedor atualizado com sucesso.' : 'Fornecedor cadastrado com sucesso.')
    await load()
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !companyId) return
    if (productForm.product_type !== 'finished' && (!Number.isFinite(Number(productForm.purchase_unit_factor)) || Number(productForm.purchase_unit_factor) <= 0 || !productForm.purchase_unit_label.trim())) { setError('Informe uma embalagem de compra e um conteúdo maior que zero.'); return }
    if (productForm.product_type === 'finished' && (!Number.isFinite(Number(productForm.sale_price)) || Number(productForm.sale_price) <= 0)) {
      setError('Informe um preço de venda maior que zero para o produto acabado.')
      return
    }
    setSaving(true); setError('')
    const stockUnitCode = units.find(u => u.id === productForm.unit_id)?.code || 'UN'
    const normalizedPurchaseFactor = convertLength(Number(productForm.purchase_unit_factor || 1), purchaseFactorUnitCode, stockUnitCode)
    let result: { error: { message: string } | null } 
    if (editingId) {
      const payload = { company_id: companyId, code: productForm.code.trim(), name: productForm.name.trim(), description: productForm.description || null, product_type: productForm.product_type, category_id: productForm.category_id || null, unit_id: productForm.unit_id, sale_price: productForm.product_type === 'finished' ? Number(productForm.sale_price) : 0, minimum_stock: Number(productForm.minimum_stock || 0), manages_lot: productForm.manages_lot, manages_expiration: productForm.manages_expiration, purchase_unit_label: productForm.product_type === 'finished' ? null : (productForm.purchase_unit_label.trim() || 'Unidade'), purchase_unit_factor: productForm.product_type === 'finished' ? 1 : normalizedPurchaseFactor }
      result = await supabase.from('products').update(payload).eq('id', editingId).eq('company_id', companyId)
    } else {
      let lastError: { message: string } | null = null
      result = { error: null }
      for (let attempt = 0; attempt < 4; attempt++) {
        const { data: existing, error: lookupError } = await supabase.from('products').select('code').eq('company_id', companyId)
        if (lookupError) { result = { error: lookupError }; break }
        const code = nextProductCode(productForm.product_type, (existing || []).map(item => item.code))
        const payload = { company_id: companyId, code, name: productForm.name.trim(), description: productForm.description || null, product_type: productForm.product_type, category_id: productForm.category_id || null, unit_id: productForm.unit_id, sale_price: productForm.product_type === 'finished' ? Number(productForm.sale_price) : 0, minimum_stock: Number(productForm.minimum_stock || 0), manages_lot: productForm.manages_lot, manages_expiration: productForm.manages_expiration, purchase_unit_label: productForm.product_type === 'finished' ? null : (productForm.purchase_unit_label.trim() || 'Unidade'), purchase_unit_factor: productForm.product_type === 'finished' ? 1 : normalizedPurchaseFactor }
        result = await supabase.from('products').insert(payload)
        if (!result.error) break
        lastError = result.error
        if (!/duplicate key|unique constraint/i.test(result.error.message)) break
      }
      if (result.error && lastError && /duplicate key|unique constraint/i.test(result.error.message)) result = { error: { message: 'Não foi possível reservar um código interno exclusivo. Tente salvar novamente.' } }
    }
    setSaving(false)
    if (result.error) { setError(result.error.message); return }
    setShowForm(false); setNotice(editingId ? 'Produto atualizado com sucesso.' : 'Produto cadastrado com sucesso.')
    await load()
  }

  async function toggleActive(kind: Tab, id: string, active: boolean) {
    if (!supabase || !companyId) return
    setError(''); setNotice('')
    const result = kind === 'products'
      ? await supabase.from('products').update({ is_active: !active }).eq('id', id).eq('company_id', companyId)
      : await supabase.from('suppliers').update({ is_active: !active }).eq('id', id).eq('company_id', companyId)
    if (result.error) setError(result.error.message)
    else { setNotice(active ? 'Cadastro inativado. O histórico foi preservado.' : 'Cadastro reativado.'); await load() }
  }

  return <div className="catalog-module">
    <div className="welcome-row"><div><p className="eyebrow">CADASTROS • BASE OPERACIONAL</p><h1>{mode === 'products' ? 'Cadastro de produtos' : 'Cadastro de fornecedores'}</h1><p className="muted">{mode === 'products' ? 'Gerencie ingredientes, embalagens e produtos acabados utilizados pela Charmell.' : 'Gerencie os fornecedores de ingredientes, embalagens e demais materiais.'}</p></div></div>
    <div className="catalog-toolbar">
      <div className="catalog-actions"><label className="catalog-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder={tab === 'products' ? 'Buscar produto ou código...' : 'Buscar fornecedor...'} /></label><button className="primary-button" onClick={startNew}><Plus size={16}/> Novo {tab === 'products' ? 'produto' : 'fornecedor'}</button></div>
    </div>
    {notice && <div className="catalog-notice"><Check size={16}/>{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    {error && <div className="catalog-error">{error}</div>}
    {showForm && <section className="catalog-form-card">
      <div className="catalog-form-heading"><div><h2>{editingId ? 'Editar' : 'Novo'} {tab === 'products' ? 'produto' : 'fornecedor'}</h2><p>Preencha os dados abaixo. Campos com * são obrigatórios.</p></div><button className="icon-button" onClick={() => setShowForm(false)} aria-label="Fechar formulário"><X size={17}/></button></div>
      {tab === 'suppliers' ? <form onSubmit={saveSupplier} className="catalog-form-grid">
        <label className="span-2">Razão social / Nome *<input required maxLength={160} value={supplierForm.name} onChange={e => setSupplierForm({ ...supplierForm, name: e.target.value })}/></label>
        <label>Nome fantasia <small>Se não informado, será igual à razão social.</small><input value={supplierForm.trade_name} onChange={e => setSupplierForm({ ...supplierForm, trade_name: e.target.value })}/></label>
        <label>CPF / CNPJ<input value={supplierForm.tax_id} onChange={e => setSupplierForm({ ...supplierForm, tax_id: e.target.value })}/></label>
        <label>Contato<input value={supplierForm.contact_name} onChange={e => setSupplierForm({ ...supplierForm, contact_name: e.target.value })}/></label>
        <label>Telefone<input value={supplierForm.phone} onChange={e => setSupplierForm({ ...supplierForm, phone: e.target.value })}/></label>
        <label>E-mail<input type="email" value={supplierForm.email} onChange={e => setSupplierForm({ ...supplierForm, email: e.target.value })}/></label>
        <label>CEP<input value={supplierForm.postal_code} onChange={e => setSupplierForm({ ...supplierForm, postal_code: e.target.value })}/></label>
        <label className="span-2">Endereço<input value={supplierForm.address} onChange={e => setSupplierForm({ ...supplierForm, address: e.target.value })}/></label>
        <label>Cidade<input value={supplierForm.city} onChange={e => setSupplierForm({ ...supplierForm, city: e.target.value })}/></label>
        <label>UF<input maxLength={2} value={supplierForm.state} onChange={e => setSupplierForm({ ...supplierForm, state: e.target.value.toUpperCase() })}/></label>
        <label className="span-2">Observações<textarea rows={2} value={supplierForm.notes} onChange={e => setSupplierForm({ ...supplierForm, notes: e.target.value })}/></label>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving}>{saving ? 'Salvando...' : 'Salvar fornecedor'}</button></div>
      </form> : <form onSubmit={saveProduct} className="catalog-form-grid">
        <label>Código interno automático<input readOnly value={productForm.code} placeholder="Gerado automaticamente"/><small>Gerado pelo sistema conforme o tipo de produto.</small></label>
        <label>Nome do produto *<input required maxLength={160} value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} placeholder="Ex.: Chocolate em pó"/></label>
        <label>Tipo *<span className="select-wrap"><select value={productForm.product_type} onChange={e => setProductForm({ ...productForm, product_type: e.target.value, code: nextProductCode(e.target.value, products.map(p => p.code)), category_id: '', sale_price: e.target.value === 'finished' ? (productForm.product_type === 'finished' ? productForm.sale_price : '') : '0' })}><option value="ingredient">Ingrediente</option><option value="packaging">Embalagem</option><option value="finished">Produto acabado</option><option value="other">Outro material</option></select><ChevronDown size={15}/></span></label>
        <label>Unidade de medida *<span className="select-wrap"><select required value={productForm.unit_id} onChange={e => { const selectedUnit = units.find(u => u.id === e.target.value); const nextCode = selectedUnit?.code || 'UN'; const adjusted = convertLength(Number(productForm.purchase_unit_factor || 1), purchaseFactorUnitCode, nextCode); setProductForm({ ...productForm, unit_id: e.target.value, purchase_unit_factor: String(adjusted) }); setPurchaseFactorUnitCode(nextCode) }}><option value="">Selecione</option>{units.map(u => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}</select><ChevronDown size={15}/></span></label>
        <label>Categoria<span className="select-wrap"><select value={productForm.category_id} onChange={e => setProductForm({ ...productForm, category_id: e.target.value })}><option value="">Sem categoria</option>{availableCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown size={15}/></span></label>
        {productForm.product_type === 'finished' && <label>Preço de venda (R$) *<input required type="number" min="0.01" step="0.01" value={productForm.sale_price} onChange={e => setProductForm({ ...productForm, sale_price: e.target.value })}/></label>}
        <label>Estoque mínimo<input type="number" min="0" step="0.001" value={productForm.minimum_stock} onChange={e => setProductForm({ ...productForm, minimum_stock: e.target.value })}/></label>
        {productForm.product_type !== 'finished' && <><label>Embalagem padrão de compra<input required maxLength={40} value={productForm.purchase_unit_label} onChange={e => setProductForm({ ...productForm, purchase_unit_label: e.target.value })} placeholder="Ex.: Garrafa, pacote, lata"/></label><label>Conteúdo por embalagem ({purchaseFactorUnitCode || 'unidade'})<input required type="number" min="0.000001" step="0.000001" value={productForm.purchase_unit_factor} onChange={e => setProductForm({ ...productForm, purchase_unit_factor: e.target.value })}/><small>Informe o conteúdo na unidade selecionada.</small></label>{isLengthUnit(units.find(u => u.id === productForm.unit_id)?.code) && <label>Unidade do conteúdo<span className="select-wrap"><select value={purchaseFactorUnitCode} onChange={e => { const adjusted = convertLength(Number(productForm.purchase_unit_factor || 1), purchaseFactorUnitCode, e.target.value); setProductForm({ ...productForm, purchase_unit_factor: String(adjusted) }); setPurchaseFactorUnitCode(e.target.value) }}><option value="M">Metro (m)</option><option value="CM">Centímetro (cm)</option></select><ChevronDown size={15}/></span><small>O sistema converte automaticamente para a unidade de estoque.</small></label>}</>}
        <label className="span-2">Descrição<textarea rows={2} value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })}/></label>
        <div className="catalog-checks"><label><input type="checkbox" checked={productForm.manages_lot} onChange={e => setProductForm({ ...productForm, manages_lot: e.target.checked })}/> Controlar por lote</label><label><input type="checkbox" checked={productForm.manages_expiration} onChange={e => setProductForm({ ...productForm, manages_expiration: e.target.checked, manages_lot: e.target.checked ? true : productForm.manages_lot })}/> Controlar validade</label></div>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving || !units.length}>{saving ? 'Salvando...' : 'Salvar produto'}</button></div>
      </form>}
    </section>}
    <section className="catalog-table-card">
      {loading ? <div className="catalog-empty">Carregando cadastros...</div> : tab === 'products' ? filteredProducts.length ? <div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto</th><th>Tipo</th><th>Unidade</th><th>Preço de venda</th><th>Estoque mínimo</th><th>Status</th><th></th></tr></thead><tbody>{filteredProducts.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.code}{p.category?.name ? ' • ' + p.category.name : ''}</small></td><td>{typeLabel[p.product_type] || p.product_type}</td><td>{p.unit?.code || '—'}</td><td>{p.product_type === 'finished' ? (Number(p.sale_price) > 0 ? money(Number(p.sale_price)) : 'Definir preço') : '—'}</td><td>{Number(p.minimum_stock).toLocaleString('pt-BR')}</td><td><span className={p.is_active ? 'status-active' : 'status-inactive'}>{p.is_active ? 'Ativo' : 'Inativo'}</span></td><td><div className="table-actions"><button onClick={() => editProduct(p)} title="Editar"><Edit3 size={15}/></button><button onClick={() => void toggleActive('products', p.id, p.is_active)} title={p.is_active ? 'Inativar' : 'Reativar'}>{p.is_active ? <X size={15}/> : <Check size={15}/>}</button></div></td></tr>)}</tbody></table></div> : <div className="catalog-empty"><Package size={25}/><strong>Nenhum produto cadastrado</strong><span>Cadastre ingredientes, embalagens e produtos acabados para começar.</span><button className="primary-button" onClick={startNew}><Plus size={15}/> Cadastrar primeiro produto</button></div> : filteredSuppliers.length ? <div className="table-scroll"><table className="catalog-table"><thead><tr><th>Fornecedor</th><th>Documento</th><th>Contato</th><th>Localidade</th><th>Status</th><th></th></tr></thead><tbody>{filteredSuppliers.map(s => <tr key={s.id}><td><strong>{s.name}</strong><small>{s.trade_name || '—'}</small></td><td>{s.tax_id || '—'}</td><td>{s.phone || s.email || '—'}</td><td>{[s.city, s.state].filter(Boolean).join(' / ') || '—'}</td><td><span className={s.is_active ? 'status-active' : 'status-inactive'}>{s.is_active ? 'Ativo' : 'Inativo'}</span></td><td><div className="table-actions"><button onClick={() => editSupplier(s)} title="Editar"><Edit3 size={15}/></button><button onClick={() => void toggleActive('suppliers', s.id, s.is_active)} title={s.is_active ? 'Inativar' : 'Reativar'}>{s.is_active ? <X size={15}/> : <Check size={15}/>}</button></div></td></tr>)}</tbody></table></div> : <div className="catalog-empty"><Building2 size={25}/><strong>Nenhum fornecedor cadastrado</strong><span>Cadastre os fornecedores de ingredientes e embalagens da Charmell.</span><button className="primary-button" onClick={startNew}><Plus size={15}/> Cadastrar primeiro fornecedor</button></div>}
    </section>
    <p className="catalog-footnote">Cadastros inativados permanecem no histórico e podem ser reativados. Produtos e fornecedores já utilizados em operações não serão apagados automaticamente.</p>
  </div>
}

export function ProductsModule() { return <CatalogModule mode="products" /> }
export function SuppliersModule() { return <CatalogModule mode="suppliers" /> }
