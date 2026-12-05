import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, Check, ChevronDown, ClipboardList, Edit3, History, Plus, Search, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Product = { id: string; code: string; name: string; product_type: string; unit_id: string; average_cost: number; is_active: boolean; unit?: { code: string } | null }
type Recipe = { id: string; product_id: string; version: number; yield_quantity: number; total_cost: number; unit_cost: number; instructions: string | null; notes: string | null; is_current: boolean; created_at: string }
type RecipeItem = { id?: string; recipe_id?: string; ingredient_product_id: string; quantity: number; unit_cost_snapshot: number; line_cost: number; line_order: number; component_name?: string | null; notes: string | null }
type DraftItem = { product_id: string; quantity: string; component_name: string; notes: string }
const money = (value: number) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const quantity = (value: number) => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 })
const emptyItem = (componentName = 'Geral'): DraftItem => ({ product_id: '', quantity: '1', component_name: componentName, notes: '' })
const productTypeLabel: Record<string, string> = { ingredient: 'Ingrediente', packaging: 'Embalagem' }

export default function RecipesModule() {
  const [companyId, setCompanyId] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [items, setItems] = useState<RecipeItem[]>([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [expandedId, setExpandedId] = useState('')
  const [formProductId, setFormProductId] = useState('')
  const [yieldQuantity, setYieldQuantity] = useState('1')
  const [instructions, setInstructions] = useState('')
  const [notes, setNotes] = useState('')
  const [draftItems, setDraftItems] = useState<DraftItem[]>([emptyItem()])
  const [components, setComponents] = useState<string[]>(['Geral'])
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
    const [productResult, recipeResult, itemResult] = await Promise.all([
      supabase.from('products').select('id,code,name,product_type,unit_id,average_cost,is_active,unit:measure_units(code)').eq('company_id', membership.company_id).order('name'),
      supabase.from('recipes').select('id,product_id,version,yield_quantity,total_cost,unit_cost,instructions,notes,is_current,created_at').eq('company_id', membership.company_id).order('created_at', { ascending: false }),
      supabase.from('recipe_items').select('id,recipe_id,ingredient_product_id,quantity,unit_cost_snapshot,line_cost,line_order,component_name,notes').eq('company_id', membership.company_id).order('line_order'),
    ])
    const firstError = productResult.error || recipeResult.error || itemResult.error
    if (firstError) setError(firstError.message)
    else {
      setProducts((productResult.data || []) as unknown as Product[])
      setRecipes((recipeResult.data || []) as Recipe[])
      setItems((itemResult.data || []) as RecipeItem[])
    }
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const finishedProducts = products.filter(p => p.product_type === 'finished' && p.is_active)
  const ingredients = products.filter(p => ['ingredient', 'packaging'].includes(p.product_type) && p.is_active)
  const productById = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const recipeById = useMemo(() => new Map(recipes.map(r => [r.id, r])), [recipes])
  const currentRecipes = recipes.filter(r => r.is_current)
  const currentProductIds = new Set(currentRecipes.map(r => r.product_id))
  const availableProducts = finishedProducts.filter(p => !currentProductIds.has(p.id))
  const filteredRecipes = currentRecipes.filter(r => {
    const p = productById.get(r.product_id)
    return [p?.name, p?.code].join(' ').toLowerCase().includes(search.toLowerCase())
  })
  const draftTotal = draftItems.reduce((sum, item) => {
    const product = productById.get(item.product_id)
    return sum + Number(item.quantity || 0) * Number(product?.average_cost || 0)
  }, 0)
  const yieldNumber = Number(yieldQuantity || 0)
  const draftUnitCost = yieldNumber > 0 ? draftTotal / yieldNumber : 0
  const missingCosts = draftItems.filter(item => item.product_id && Number(productById.get(item.product_id)?.average_cost || 0) <= 0).length
  const repeatedIngredientCount = new Set(draftItems.filter(item => item.product_id && draftItems.filter(other => other.product_id === item.product_id).length > 1).map(item => item.product_id)).size

  function startNew(productId = '') {
    setError(''); setNotice('')
    setFormProductId(productId)
    setYieldQuantity('1')
    setInstructions('')
    setNotes('')
    setComponents(['Geral'])
    setDraftItems([emptyItem('Geral')])
    setShowForm(true)
  }

  function createNextVersion(recipe: Recipe) {
    const previousItems = items.filter(item => item.recipe_id === recipe.id).sort((a,b) => a.line_order - b.line_order)
    setFormProductId(recipe.product_id)
    setYieldQuantity(String(recipe.yield_quantity))
    setInstructions(recipe.instructions || '')
    setNotes(recipe.notes || '')
    const previousComponents = [...new Set(previousItems.map(item => item.component_name || 'Geral'))]
    setComponents(previousComponents.length ? previousComponents : ['Geral'])
    setDraftItems(previousItems.map(item => ({ product_id: item.ingredient_product_id, quantity: String(item.quantity), component_name: item.component_name || 'Geral', notes: item.notes || '' })))
    setError(''); setNotice(''); setShowForm(true)
  }

  function updateItem(index: number, changes: Partial<DraftItem>) {
    setDraftItems(current => current.map((item, i) => i === index ? { ...item, ...changes } : item))
  }

  async function saveRecipe(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !companyId) return
    if (draftItems.some(item => !item.product_id || Number(item.quantity) <= 0)) {
      setError('Selecione um insumo e informe uma quantidade maior que zero em cada linha.')
      return
    }
    if (!formProductId || Number(yieldQuantity) <= 0 || !components.length || components.some(name => !name.trim())) {
      setError('Informe o produto, o rendimento e nomes válidos para as etapas.')
      return
    }
    if (new Set(components.map(name => name.trim().toLowerCase())).size !== components.length) {
      setError('Cada etapa precisa ter um nome diferente.')
      return
    }
    setSaving(true); setError('')
    const { error: saveError } = await supabase.rpc('save_recipe_version', {
      p_company_id: companyId,
      p_product_id: formProductId,
      p_yield_quantity: Number(yieldQuantity),
      p_instructions: instructions,
      p_notes: notes,
      p_items: draftItems.map(item => ({ product_id: item.product_id, quantity: Number(item.quantity), component_name: item.component_name, notes: item.notes || null })),
    })
    setSaving(false)
    if (saveError) { setError(saveError.message); return }
    setShowForm(false)
    setNotice('Ficha técnica salva. A versão anterior foi preservada no histórico.')
    await load()
  }

  function itemsFor(recipeId: string) {
    return items.filter(item => item.recipe_id === recipeId).sort((a,b) => a.line_order - b.line_order)
  }

  function recipeVersionCount(productId: string) {
    return recipes.filter(r => r.product_id === productId).length
  }

  return <div className="recipes-module">
    <div className="welcome-row"><div><p className="eyebrow">PRODUÇÃO • CUSTOS E RECEITAS</p><h1>Fichas técnicas</h1><p className="muted">Cadastre receitas, rendimento e custo real dos produtos acabados.</p></div></div>
    <div className="catalog-toolbar">
      <div className="recipe-summary"><div><span>Produtos acabados</span><strong>{finishedProducts.length}</strong></div><div><span>Fichas atuais</span><strong>{currentRecipes.length}</strong></div><div><span>Versões históricas</span><strong>{recipes.length - currentRecipes.length}</strong></div></div>
      <div className="catalog-actions"><label className="catalog-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar produto ou código..."/></label><button className="primary-button" onClick={() => startNew()} disabled={!availableProducts.length}><Plus size={16}/> Nova ficha técnica</button></div>
    </div>
    {notice && <div className="catalog-notice"><Check size={16}/>{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    {error && <div className="catalog-error">{error}</div>}
    {showForm && <section className="catalog-form-card recipe-form-card">
      <div className="catalog-form-heading"><div><h2>Nova versão da ficha técnica</h2><p>Os custos são calculados pelo custo médio atual de cada ingrediente ou embalagem.</p></div><button className="icon-button" onClick={() => setShowForm(false)} aria-label="Fechar formulário"><X size={17}/></button></div>
      <form onSubmit={saveRecipe} className="catalog-form-grid">
        <label className="span-2">Produto acabado *<span className="select-wrap"><select required value={formProductId} onChange={e => setFormProductId(e.target.value)}><option value="">Selecione o produto acabado</option>{finishedProducts.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select><ChevronDown size={15}/></span></label>
        <label>Rendimento da receita *<input required type="number" min="0.0001" step="0.0001" value={yieldQuantity} onChange={e => setYieldQuantity(e.target.value)}/><small className="recipe-field-help">Na unidade cadastrada no produto acabado.</small></label>
        <label>Unidade de saída<input readOnly value={productById.get(formProductId)?.unit?.code || 'Selecione o produto'}/></label>
        <label className="span-2">Modo de preparo<textarea rows={3} value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Descreva as etapas de preparo..."/></label>
        <div className="recipe-items-heading span-2"><div><h3>Composição da receita</h3><p>Organize os ingredientes dentro de cada etapa: massa, recheio, cobertura, calda ou finalização.</p></div><button type="button" className="secondary-button" onClick={() => { const name = `Etapa ${components.length + 1}`; setComponents(current => [...current, name]) }}><Plus size={14}/> Adicionar etapa</button></div>
        <div className="recipe-stages span-2">{components.map((name, index) => {
          const stageItems = draftItems.map((item, itemIndex) => ({ item, itemIndex })).filter(entry => entry.item.component_name === name)
          const stageTotal = stageItems.reduce((sum, entry) => sum + Number(entry.item.quantity || 0) * Number(productById.get(entry.item.product_id)?.average_cost || 0), 0)
          return <section className="recipe-stage-card" key={`${index}-${name}`}>
            <div className="recipe-stage-card-head">
              <div className="recipe-stage-title"><span className="recipe-stage-number">{String(index + 1).padStart(2,'0')}</span><label><span>Nome da etapa</span><input aria-label="Nome da etapa" value={name} onChange={e => { const next = e.target.value; setComponents(current => current.map((value, i) => i === index ? next : value)); setDraftItems(current => current.map(item => item.component_name === name ? { ...item, component_name: next } : item)) }}/></label></div>
              <div className="recipe-stage-total"><small>Subtotal</small><strong>{money(stageTotal)}</strong></div>
              <button type="button" className="table-icon-button" disabled={components.length === 1} onClick={() => { const target = components[index === 0 ? 1 : 0]; setDraftItems(current => current.map(item => item.component_name === name ? { ...item, component_name: target } : item)); setComponents(current => current.filter((_, i) => i !== index)) }} title="Remover etapa"><X size={15}/></button>
            </div>
            {stageItems.length > 0 ? <div className="recipe-stage-ingredients">{stageItems.map(({item,itemIndex}) => {
              const product = productById.get(item.product_id)
              const lineCost = Number(item.quantity || 0) * Number(product?.average_cost || 0)
              return <div className="recipe-ingredient-row" key={itemIndex}>
                <div className="recipe-ingredient-name"><span>Insumo / embalagem *</span><span className="select-wrap"><select required value={item.product_id} onChange={e => updateItem(itemIndex,{product_id:e.target.value})}><option value="">Selecione o insumo</option>{ingredients.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name} ({productTypeLabel[p.product_type]})</option>)}</select><ChevronDown size={15}/></span></div>
                <label>Quantidade *<input required type="number" min="0.0001" step="0.0001" value={item.quantity} onChange={e => updateItem(itemIndex,{quantity:e.target.value})}/></label>
                <label>Custo unitário<input readOnly value={money(Number(product?.average_cost || 0)) + (product?.unit?.code ? ' / ' + product.unit.code : '')}/></label>
                <div className="recipe-ingredient-cost"><small>Custo do item</small><strong>{money(lineCost)}</strong></div>
                <label className="recipe-ingredient-note">Observação<input value={item.notes} onChange={e => updateItem(itemIndex,{notes:e.target.value})} placeholder="Opcional"/></label>
                <button type="button" className="table-icon-button recipe-remove-ingredient" disabled={draftItems.length === 1} onClick={() => setDraftItems(current => current.filter((_,i) => i !== itemIndex))} aria-label="Remover ingrediente"><X size={15}/></button>
              </div>
            })}</div> : <p className="recipe-stage-empty">Nenhum ingrediente nesta etapa ainda.</p>}
            <button type="button" className="recipe-add-ingredient" onClick={() => setDraftItems(current => [...current, emptyItem(name)])}><Plus size={14}/> Adicionar ingrediente nesta etapa</button>
          </section>
        })}</div>
        <div className="recipe-cost-panel span-2"><div><span>Custo total da receita</span><strong>{money(draftTotal)}</strong></div><div><span>Custo por unidade produzida</span><strong>{money(draftUnitCost)}</strong></div></div>
        {repeatedIngredientCount > 0 && <div className="purchase-warning span-2"><AlertCircle size={15}/>{repeatedIngredientCount} insumo(s) aparecem em mais de uma linha. Isso é permitido: o mesmo insumo pode ser usado em etapas diferentes e cada uso será calculado separadamente.</div>}
        {missingCosts > 0 && <div className="purchase-warning span-2"><AlertCircle size={15}/>{missingCosts} item(ns) ainda sem custo médio registrado. Registre e receba uma compra para atualizar os custos antes de confiar neste cálculo.</div>}
        <label className="span-2">Observações gerais<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Opcional"/></label>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving || !formProductId || Number(yieldQuantity) <= 0 || !draftItems.length}>{saving ? 'Salvando...' : 'Salvar ficha técnica'}</button></div>
      </form>
    </section>}
    <section className="catalog-table-card">
      {loading ? <div className="catalog-empty">Carregando fichas técnicas...</div> : filteredRecipes.length ? <div className="table-scroll"><table className="catalog-table recipe-table"><thead><tr><th>Produto acabado</th><th>Versão</th><th>Rendimento</th><th>Custo da receita</th><th>Custo unitário</th><th>Status</th><th>Ações</th></tr></thead><tbody>{filteredRecipes.map(recipe => {
        const product = productById.get(recipe.product_id)
        return <tr key={recipe.id}>
          <td><strong>{product?.name || 'Produto não encontrado'}</strong><small>{product?.code || '—'} • {recipeVersionCount(recipe.product_id)} versão(ões)</small></td>
          <td>v{recipe.version}</td><td>{quantity(recipe.yield_quantity)} {product?.unit?.code || ''}</td><td>{money(Number(recipe.total_cost))}</td><td><strong>{money(Number(recipe.unit_cost))}</strong></td><td><span className="status-active">Atual</span></td>
          <td><div className="table-actions"><button title="Criar nova versão" onClick={() => createNextVersion(recipe)}><Edit3 size={15}/></button><button title="Ver composição" onClick={() => setExpandedId(expandedId === recipe.id ? '' : recipe.id)}><ClipboardList size={15}/></button></div></td>
        </tr>
      })}</tbody></table>
      {expandedId && recipeById.has(expandedId) && <div className="recipe-detail-panel"><div className="recipe-detail-head"><strong>Composição da versão v{recipeById.get(expandedId)?.version}</strong><button className="table-icon-button" onClick={() => setExpandedId('')}><X size={15}/></button></div><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Etapa</th><th>Insumo</th><th>Quantidade</th><th>Custo unitário</th><th>Custo total</th></tr></thead><tbody>{itemsFor(expandedId).map(item => { const p = productById.get(item.ingredient_product_id); return <tr key={item.id}><td>{item.component_name || 'Geral'}</td><td><strong>{p?.name || 'Insumo'}</strong><small>{p?.code || '—'}</small></td><td>{quantity(item.quantity)} {p?.unit?.code || ''}</td><td>{money(Number(item.unit_cost_snapshot))}</td><td>{money(Number(item.line_cost))}</td></tr> })}</tbody></table></div><p className="catalog-footnote">Custos registrados nesta versão são históricos e não mudam quando o custo médio do insumo for atualizado.</p></div>}
    </div> : <div className="catalog-empty"><ClipboardList size={25}/><strong>Nenhuma ficha técnica cadastrada</strong><span>Cadastre primeiro os ingredientes, embalagens e produtos acabados. Depois monte a receita de cada produto.</span><button className="primary-button" onClick={() => startNew()} disabled={!finishedProducts.length || !ingredients.length}><Plus size={15}/> Criar primeira ficha</button></div>}
    </section>
    <div className="recipe-history-row"><div><History size={16}/><span>Histórico de versões</span><small>{recipes.length - currentRecipes.length} versão(ões) anterior(es)</small></div><button className="secondary-button" onClick={() => setShowHistory(value => !value)}>{showHistory ? 'Ocultar histórico' : 'Consultar histórico'}</button></div>
    {showHistory && <section className="catalog-table-card"><div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto</th><th>Versão</th><th>Data</th><th>Custo da receita</th><th>Custo unitário</th></tr></thead><tbody>{recipes.filter(r => !r.is_current).map(recipe => { const p = productById.get(recipe.product_id); return <tr key={recipe.id}><td><strong>{p?.name || 'Produto'}</strong><small>{p?.code || '—'}</small></td><td>v{recipe.version}</td><td>{new Date(recipe.created_at).toLocaleDateString('pt-BR')}</td><td>{money(Number(recipe.total_cost))}</td><td>{money(Number(recipe.unit_cost))}</td></tr> })}{!recipes.some(r => !r.is_current) && <tr><td colSpan={5}>Nenhuma versão anterior registrada.</td></tr>}</tbody></table></div></section>}
    <p className="catalog-footnote">Cada salvamento cria uma nova versão e preserva a composição, as etapas e os custos anteriores. As quantidades usam a unidade de estoque cadastrada para cada insumo; conversões entre unidades devem ser feitas no cadastro do item, para manter o custo correto.</p>
  </div>
}
