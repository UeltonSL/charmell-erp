import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Edit3, Package, Plus, Search, Send, Store, Wallet, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Partner = { id: string; name: string; trade_name: string | null; tax_id: string | null; contact_name: string | null; phone: string | null; email: string | null; postal_code: string | null; address: string | null; city: string | null; state: string | null; commission_type: 'fixed_per_unit' | 'percentage'; commission_value: number; settlement_frequency: string; is_active: boolean; notes: string | null }
type Location = { id: string; name: string; location_type: string }
type Product = { id: string; name: string; code: string; sale_price: number; manages_expiration: boolean; unit?: { code: string } | null }
type Lot = { lot_id: string; product_id: string; stock_location_id: string; lot_code: string; expiration_date: string | null; quantity_on_hand: number; unit_cost: number; product?: Product | null }
type Remittance = { id: string; remittance_code: string; status: string; created_at: string; sent_at: string | null; partner?: { name: string } | null; items?: { id: string; quantity_sent: number; quantity_sold: number; quantity_returned: number; quantity_lost: number; sale_price: number; product?: { name: string } | null }[] }
type OpenItem = { id: string; remittance_id: string; quantity_sent: number; quantity_sold: number; quantity_returned: number; quantity_lost: number; sale_price: number; remittance?: { partner_id: string; remittance_code: string; status: string }; product?: { name: string; unit?: { code: string } | null } }
type Settlement = { id: string; settlement_code: string; gross_sales: number; partner_commission: number; net_amount: number; paid_amount: number; status: string; created_at: string; partner?: { name: string } | null }
const money = (n: number) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const qty = (n: number) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 4 })
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-') }
const emptyPartner = { name: '', trade_name: '', tax_id: '', contact_name: '', phone: '', email: '', postal_code: '', address: '', city: '', state: '', commission_type: 'fixed_per_unit' as const, commission_value: '0', settlement_frequency: 'weekly', notes: '' }

export default function ConsignmentModule() {
  const [tab, setTab] = useState<'partners' | 'remittances' | 'settlements'>('partners')
  const [companyId, setCompanyId] = useState('')
  const [partners, setPartners] = useState<Partner[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [lots, setLots] = useState<Lot[]>([])
  const [remittances, setRemittances] = useState<Remittance[]>([])
  const [openItems, setOpenItems] = useState<OpenItem[]>([])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [partnerFormOpen, setPartnerFormOpen] = useState(false)
  const [editingPartner, setEditingPartner] = useState('')
  const [partnerForm, setPartnerForm] = useState<{ name: string; trade_name: string; tax_id: string; contact_name: string; phone: string; email: string; postal_code: string; address: string; city: string; state: string; commission_type: 'fixed_per_unit' | 'percentage'; commission_value: string; settlement_frequency: string; notes: string }>(emptyPartner)
  const [remittanceFormOpen, setRemittanceFormOpen] = useState(false)
  const [partnerId, setPartnerId] = useState('')
  const [sourceLocationId, setSourceLocationId] = useState('')
  const [lines, setLines] = useState([{ lot_id: '', quantity: '1', sale_price: '' }])
  const [settlementPartner, setSettlementPartner] = useState('')
  const [quantities, setQuantities] = useState<Record<string, { sold: string; returned: string; lost: string }>>({})
  const [paidAmount, setPaidAmount] = useState('0')
  const [periodStart, setPeriodStart] = useState(today())
  const [periodEnd, setPeriodEnd] = useState(today())

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) { setError('Não foi possível identificar o usuário conectado.'); setLoading(false); return }
    const { data: membership, error: memberError } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).single()
    if (memberError || !membership) { setError('Empresa ativa não encontrada.'); setLoading(false); return }
    const cid = membership.company_id as string
    setCompanyId(cid)
    const [p, l, pr, b, r, oi, st] = await Promise.all([
      supabase.from('partners').select('id,name,trade_name,tax_id,contact_name,phone,email,postal_code,address,city,state,commission_type,commission_value,settlement_frequency,is_active,notes').eq('company_id', cid).order('name'),
      supabase.from('stock_locations').select('id,name,location_type').eq('company_id', cid).eq('location_type', 'own').eq('is_active', true).order('name'),
      supabase.from('products').select('id,name,code,sale_price,manages_expiration,unit:measure_units(code)').eq('company_id', cid).eq('product_type', 'finished').eq('is_active', true).order('name'),
      supabase.from('stock_balances').select('lot_id,product_id,stock_location_id,lot_code,expiration_date,quantity_on_hand,unit_cost').eq('company_id', cid).gt('quantity_on_hand', 0),
      supabase.from('consignment_remittances').select('id,remittance_code,status,created_at,sent_at,partner:partners(name),items:consignment_remittance_items(id,quantity_sent,quantity_sold,quantity_returned,quantity_lost,sale_price,product:products(name))').eq('company_id', cid).order('created_at', { ascending: false }),
      supabase.from('consignment_remittance_items').select('id,remittance_id,quantity_sent,quantity_sold,quantity_returned,quantity_lost,sale_price,remittance:consignment_remittances!inner(partner_id,remittance_code,status),product:products(name,unit:measure_units(code))').eq('company_id', cid),
      supabase.from('consignment_settlements').select('id,settlement_code,gross_sales,partner_commission,net_amount,paid_amount,status,created_at,partner:partners(name)').eq('company_id', cid).order('created_at', { ascending: false }),
    ])
    const firstError = p.error || l.error || pr.error || b.error || r.error || oi.error || st.error
    if (firstError) setError(firstError.message)
    else {
      setPartners((p.data || []) as unknown as Partner[])
      setLocations((l.data || []) as Location[])
      const productMap = new Map((pr.data || []).map((x: any) => [x.id, x]))
      setLots((b.data || []).map((x: any) => ({ ...x, product: productMap.get(x.product_id) || null })) as Lot[])
      setRemittances((r.data || []) as unknown as Remittance[])
      setOpenItems((oi.data || []) as unknown as OpenItem[])
      setSettlements((st.data || []) as unknown as Settlement[])
    }
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const filteredPartners = useMemo(() => partners.filter(p => [p.name,p.trade_name,p.contact_name,p.phone].join(' ').toLowerCase().includes(search.toLowerCase())), [partners,search])
  const availableItems = useMemo(() => openItems.filter(i => i.remittance?.status === 'sent' && i.remittance.partner_id === settlementPartner && Number(i.quantity_sent)-Number(i.quantity_sold)-Number(i.quantity_returned)-Number(i.quantity_lost) > 0), [openItems,settlementPartner])
  const selectedLots = lots.filter(l => l.stock_location_id === sourceLocationId && l.product?.id)
  const remaining = (i: OpenItem) => Number(i.quantity_sent)-Number(i.quantity_sold)-Number(i.quantity_returned)-Number(i.quantity_lost)

  function startPartner(item?: Partner) {
    setEditingPartner(item?.id || '')
    setPartnerForm(item ? { name:item.name, trade_name:item.trade_name||'', tax_id:item.tax_id||'', contact_name:item.contact_name||'', phone:item.phone||'', email:item.email||'', postal_code:item.postal_code||'', address:item.address||'', city:item.city||'', state:item.state||'', commission_type:item.commission_type, commission_value:String(item.commission_value), settlement_frequency:item.settlement_frequency, notes:item.notes||'' } : emptyPartner)
    setPartnerFormOpen(true); setError(''); setNotice('')
  }

  async function savePartner(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !companyId) return
    setSaving(true); setError('')
    const payload = { company_id:companyId, name:partnerForm.name.trim(), trade_name:partnerForm.trade_name||null, tax_id:partnerForm.tax_id||null, postal_code:partnerForm.postal_code||null, address:partnerForm.address||null, city:partnerForm.city||null, state:partnerForm.state.toUpperCase()||null, contact_name:partnerForm.contact_name||null, phone:partnerForm.phone||null, email:partnerForm.email||null, commission_type:partnerForm.commission_type, commission_value:Number(partnerForm.commission_value||0), settlement_frequency:partnerForm.settlement_frequency, notes:partnerForm.notes||null }
    const result = editingPartner ? await supabase.from('partners').update(payload).eq('id',editingPartner).eq('company_id',companyId) : await supabase.from('partners').insert(payload)
    setSaving(false)
    if (result.error) { setError(result.error.message); return }
    setPartnerFormOpen(false); setNotice(editingPartner ? 'Parceiro atualizado.' : 'Parceiro cadastrado. Local de estoque consignado criado automaticamente.')
    await load()
  }

  async function createRemittance(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !companyId || !partnerId || !sourceLocationId) return
    if (lines.some(x => !x.lot_id || Number(x.quantity)<=0 || Number(x.sale_price)<0)) { setError('Preencha lote, quantidade e preço de venda em todos os itens.'); return }
    const selected = lines.map(x => ({ ...x, lot: lots.find(l => l.lot_id===x.lot_id) }))
    if (selected.some(x => !x.lot || Number(x.quantity)>Number(x.lot.quantity_on_hand))) { setError('Uma das quantidades supera o saldo disponível do lote.'); return }
    setSaving(true); setError('')
    const code = 'REM-' + new Date().toISOString().replace(/[-:TZ.]/g,'').slice(2,12) + '-' + Math.random().toString(36).slice(2,5).toUpperCase()
    const header = await supabase.from('consignment_remittances').insert({ company_id:companyId, partner_id:partnerId, source_stock_location_id:sourceLocationId, remittance_code:code, notes:null }).select('id').single()
    if (header.error || !header.data) { setSaving(false); setError(header.error?.message || 'Não foi possível criar a remessa.'); return }
    const rows = selected.map(x => ({ company_id:companyId, remittance_id:header.data.id, product_id:x.lot!.product_id, source_lot_id:x.lot!.lot_id, quantity_sent:Number(x.quantity), sale_price:Number(x.sale_price) }))
    const inserted = await supabase.from('consignment_remittance_items').insert(rows)
    if (inserted.error) { setSaving(false); setError('Remessa criada em rascunho, mas os itens não foram gravados: '+inserted.error.message); return }
    const dispatched = await supabase.rpc('dispatch_consignment', { p_remittance_id:header.data.id })
    setSaving(false)
    if (dispatched.error) { setError('Remessa salva como rascunho. Corrija o estoque ou os dados e tente novamente: '+dispatched.error.message); await load(); return }
    setRemittanceFormOpen(false); setLines([{lot_id:'',quantity:'1',sale_price:''}]); setNotice('Remessa enviada. O estoque foi transferido para o parceiro, sem registrar venda.')
    await load()
  }

  async function settle(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !settlementPartner) return
    const selected = availableItems.map(i => ({ item:i, q:quantities[i.id] || {sold:'0',returned:'0',lost:'0'} })).filter(x => Number(x.q.sold)>0 || Number(x.q.returned)>0 || Number(x.q.lost)>0)
    if (!selected.length) { setError('Informe pelo menos uma quantidade vendida, devolvida ou perdida.'); return }
    const linesPayload = selected.map(x => ({ remittance_item_id:x.item.id, sold_quantity:Number(x.q.sold||0), returned_quantity:Number(x.q.returned||0), lost_quantity:Number(x.q.lost||0) }))
    setSaving(true); setError('')
    const result = await supabase.rpc('settle_consignment', { p_partner_id:settlementPartner, p_lines:linesPayload, p_paid_amount:Number(paidAmount||0), p_paid_at:Number(paidAmount||0)>0?today():null, p_period_start:periodStart||null, p_period_end:periodEnd||null, p_notes:null })
    setSaving(false)
    if (result.error) { setError(result.error.message); return }
    setNotice('Acerto registrado. Vendas, comissão, valor líquido e movimentações de estoque foram atualizados.')
    setQuantities({}); setPaidAmount('0'); await load()
  }

  async function dispatchDraft(id: string) {
    if (!supabase) return
    setSaving(true); setError('')
    const { error: err } = await supabase.rpc('dispatch_consignment', { p_remittance_id:id })
    setSaving(false)
    if (err) setError(err.message)
    else { setNotice('Remessa enviada e estoque transferido para o parceiro.'); await load() }
  }

  async function togglePartner(p: Partner) {
    if (!supabase) return
    const { error: err } = await supabase.from('partners').update({ is_active:!p.is_active }).eq('id',p.id).eq('company_id',companyId)
    if (err) setError(err.message); else { setNotice(p.is_active?'Parceiro inativado. O histórico foi preservado.':'Parceiro reativado.'); await load() }
  }

  return <div className="catalog-module">
    <div className="welcome-row"><div><p className="eyebrow">COMERCIAL • OPERAÇÃO EXTERNA</p><h1>Consignação</h1><p className="muted">Controle os produtos enviados, vendas informadas pelos parceiros, devoluções e acertos.</p></div></div>
    <div className="catalog-toolbar">
      <div className="catalog-tabs">
        <button className={tab==='partners'?'selected':''} onClick={()=>{setTab('partners');setPartnerFormOpen(false);setError('');setNotice('')}}><Store size={16}/> Parceiros <span>{partners.length}</span></button>
        <button className={tab==='remittances'?'selected':''} onClick={()=>{setTab('remittances');setPartnerFormOpen(false);setError('');setNotice('')}}><Package size={16}/> Remessas <span>{remittances.length}</span></button>
        <button className={tab==='settlements'?'selected':''} onClick={()=>{setTab('settlements');setPartnerFormOpen(false);setError('');setNotice('')}}><Wallet size={16}/> Acertos <span>{settlements.length}</span></button>
      </div>
      <div className="catalog-actions">
        {tab==='partners' && <label className="catalog-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar parceiro..."/></label>}
        {tab==='partners' && <button className="primary-button" onClick={()=>startPartner()}><Plus size={16}/> Novo parceiro</button>}
        {tab==='remittances' && <button className="primary-button" onClick={()=>{setPartnerId(partners.find(p=>p.is_active)?.id||'');setSourceLocationId(locations[0]?.id||'');setLines([{lot_id:'',quantity:'1',sale_price:''}]);setRemittanceFormOpen(true);setError('')}}><Plus size={16}/> Nova remessa</button>}
      </div>
    </div>
    {notice && <div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    {error && <div className="catalog-error">{error}</div>}

    {partnerFormOpen && tab==='partners' && <section className="catalog-form-card">
      <div className="catalog-form-heading"><div><h2>{editingPartner?'Editar':'Novo'} parceiro</h2><p>Defina os dados de contato e a remuneração comercial deste parceiro.</p></div><button className="icon-button" onClick={()=>setPartnerFormOpen(false)}><X size={17}/></button></div>
      <form onSubmit={savePartner} className="catalog-form-grid">
        <label>Nome / Razão social *<input required value={partnerForm.name} onChange={e=>setPartnerForm({...partnerForm,name:e.target.value})}/></label>
        <label>Nome fantasia<input value={partnerForm.trade_name} onChange={e=>setPartnerForm({...partnerForm,trade_name:e.target.value})}/></label>\n        <label>CPF / CNPJ<input value={partnerForm.tax_id} onChange={e=>setPartnerForm({...partnerForm,tax_id:e.target.value})}/></label>
        <label>Contato<input value={partnerForm.contact_name} onChange={e=>setPartnerForm({...partnerForm,contact_name:e.target.value})}/></label>
        <label>Telefone<input value={partnerForm.phone} onChange={e=>setPartnerForm({...partnerForm,phone:e.target.value})}/></label>
        <label>E-mail<input type="email" value={partnerForm.email} onChange={e=>setPartnerForm({...partnerForm,email:e.target.value})}/></label>\n        <label>CEP<input value={partnerForm.postal_code} onChange={e=>setPartnerForm({...partnerForm,postal_code:e.target.value})}/></label>\n        <label className="span-2">Endereço<input value={partnerForm.address} onChange={e=>setPartnerForm({...partnerForm,address:e.target.value})}/></label>\n        <label>Cidade<input value={partnerForm.city} onChange={e=>setPartnerForm({...partnerForm,city:e.target.value})}/></label>\n        <label>UF<input maxLength={2} value={partnerForm.state} onChange={e=>setPartnerForm({...partnerForm,state:e.target.value.toUpperCase()})}/></label>
        <label>Modelo de remuneração<select value={partnerForm.commission_type} onChange={e=>setPartnerForm({...partnerForm,commission_type:e.target.value as 'fixed_per_unit'|'percentage'})}><option value="fixed_per_unit">Valor fixo por unidade</option><option value="percentage">Percentual sobre a venda</option></select></label>
        <label>{partnerForm.commission_type==='fixed_per_unit'?'Comissão por unidade (R$)':'Comissão (%)'}<input type="number" min="0" step="0.01" required value={partnerForm.commission_value} onChange={e=>setPartnerForm({...partnerForm,commission_value:e.target.value})}/></label>
        <label>Frequência de acerto<select value={partnerForm.settlement_frequency} onChange={e=>setPartnerForm({...partnerForm,settlement_frequency:e.target.value})}><option value="weekly">Semanal</option><option value="biweekly">Quinzenal</option><option value="monthly">Mensal</option><option value="other">Outra</option></select></label>
        <label className="span-2">Observações<textarea rows={2} value={partnerForm.notes} onChange={e=>setPartnerForm({...partnerForm,notes:e.target.value})}/></label>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={()=>setPartnerFormOpen(false)}>Cancelar</button><button className="primary-button" disabled={saving}>{saving?'Salvando...':'Salvar parceiro'}</button></div>
      </form>
    </section>}

    {remittanceFormOpen && tab==='remittances' && <section className="catalog-form-card">
      <div className="catalog-form-heading"><div><h2>Nova remessa de consignação</h2><p>Selecione lotes disponíveis no estoque próprio. O envio transfere o estoque, não gera venda.</p></div><button className="icon-button" onClick={()=>setRemittanceFormOpen(false)}><X size={17}/></button></div>
      <form onSubmit={createRemittance} className="catalog-form-grid">
        <label>Parceiro *<select required value={partnerId} onChange={e=>setPartnerId(e.target.value)}><option value="">Selecione</option>{partners.filter(p=>p.is_active).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Estoque de origem *<select required value={sourceLocationId} onChange={e=>{setSourceLocationId(e.target.value);setLines([{lot_id:'',quantity:'1',sale_price:''}])}}><option value="">Selecione</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <div className="span-2">
          <div className="panel-heading"><div><h3>Produtos e lotes</h3><p>O preço de venda é informado nesta remessa e pode variar entre parceiros.</p></div><button type="button" className="secondary-button" onClick={()=>setLines([...lines,{lot_id:'',quantity:'1',sale_price:''}])}><Plus size={14}/> Adicionar item</button></div>
          {lines.map((line,index)=><div className="catalog-form-grid" key={index}>
            <label className="span-2">Produto / lote *<select required value={line.lot_id} onChange={e=>{const lot=lots.find(l=>l.lot_id===e.target.value);setLines(lines.map((x,i)=>i===index?{...x,lot_id:e.target.value,sale_price: x.sale_price || String(lot?.product?.sale_price||'')}:x))}}><option value="">Selecione um lote com saldo</option>{selectedLots.map(l=><option key={l.lot_id} value={l.lot_id}>{l.product?.name} • {l.lot_code} • saldo {qty(Number(l.quantity_on_hand))}{l.expiration_date?' • vence '+new Date(l.expiration_date+'T00:00:00').toLocaleDateString('pt-BR'):''}</option>)}</select></label>
            <label>Quantidade *<input type="number" min="0.0001" step="0.0001" required value={line.quantity} onChange={e=>setLines(lines.map((x,i)=>i===index?{...x,quantity:e.target.value}:x))}/></label>
            <label>Preço ao consumidor (R$) *<input type="number" min="0" step="0.01" required value={line.sale_price} onChange={e=>setLines(lines.map((x,i)=>i===index?{...x,sale_price:e.target.value}:x))}/></label>
            {lines.length>1 && <button type="button" className="secondary-button" onClick={()=>setLines(lines.filter((_,i)=>i!==index))}>Remover item</button>}
          </div>)}
        </div>
        <div className="catalog-form-footer"><button type="button" className="secondary-button" onClick={()=>setRemittanceFormOpen(false)}>Cancelar</button><button className="primary-button" disabled={saving||!partners.some(p=>p.is_active)||!locations.length}>{saving?'Enviando...':'Salvar e enviar remessa'}</button></div>
      </form>
    </section>}

    {loading ? <section className="catalog-table-card"><div className="catalog-empty">Carregando consignações...</div></section> : tab==='partners' ? <section className="catalog-table-card">{filteredPartners.length ? <div className="table-scroll"><table className="catalog-table"><thead><tr><th>Parceiro</th><th>Contato</th><th>Remuneração</th><th>Acerto</th><th>Status</th><th></th></tr></thead><tbody>{filteredPartners.map(p=><tr key={p.id}><td><strong>{p.name}</strong><small>{p.trade_name||'—'}</small></td><td>{p.contact_name||p.phone||p.email||'—'}</td><td>{p.commission_type==='fixed_per_unit'?money(Number(p.commission_value))+' / un.':Number(p.commission_value).toLocaleString('pt-BR')+'%'}</td><td>{{weekly:'Semanal',biweekly:'Quinzenal',monthly:'Mensal',other:'Outra'}[p.settlement_frequency]}</td><td><span className={p.is_active?'status-active':'status-inactive'}>{p.is_active?'Ativo':'Inativo'}</span></td><td><div className="table-actions"><button onClick={()=>startPartner(p)} title="Editar"><Edit3 size={15}/></button><button onClick={()=>void togglePartner(p)} title={p.is_active?'Inativar':'Reativar'}>{p.is_active?<X size={15}/>:<Check size={15}/>}</button></div></td></tr>)}</tbody></table></div>:<div className="catalog-empty"><Store size={25}/><strong>Nenhum parceiro cadastrado</strong><span>Cadastre os estabelecimentos que receberão seus produtos.</span><button className="primary-button" onClick={()=>startPartner()}><Plus size={15}/> Cadastrar parceiro</button></div>}</section>
    : tab==='remittances' ? <section className="catalog-table-card">{remittances.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Remessa</th><th>Parceiro</th><th>Data</th><th>Itens</th><th>Status</th><th></th></tr></thead><tbody>{remittances.map(r=><tr key={r.id}><td><strong>{r.remittance_code}</strong></td><td>{r.partner?.name||'—'}</td><td>{new Date(r.created_at).toLocaleDateString('pt-BR')}</td><td>{r.items?.map(i=>i.product?.name+' ('+qty(Number(i.quantity_sent))+')').join(', ')||'—'}</td><td><span className={r.status==='sent'?'status-active':'status-inactive'}>{r.status==='sent'?'Enviada':r.status==='draft'?'Rascunho':'Cancelada'}</span></td><td>{r.status==='draft' && <button className="text-action" disabled={saving} onClick={()=>void dispatchDraft(r.id)}><Send size={14}/> Enviar</button>}</td></tr>)}</tbody></table></div>:<div className="catalog-empty"><Package size={25}/><strong>Nenhuma remessa registrada</strong><span>As remessas enviadas aos parceiros aparecerão aqui.</span></div>}</section>
    : <section className="catalog-table-card">
      <div className="catalog-form-card" style={{margin:0,border:0,boxShadow:'none'}}>
        <form onSubmit={settle} className="catalog-form-grid">
          <label>Parceiro *<select required value={settlementPartner} onChange={e=>{setSettlementPartner(e.target.value);setQuantities({});setPaidAmount('0')}}><option value="">Selecione o parceiro</option>{partners.filter(p=>p.is_active).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Valor recebido agora (R$)<input type="number" min="0" step="0.01" value={paidAmount} onChange={e=>setPaidAmount(e.target.value)}/></label>
          <label>Período inicial<input type="date" value={periodStart} onChange={e=>setPeriodStart(e.target.value)}/></label>
          <label>Período final<input type="date" value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)}/></label>
          <div className="span-2">
            <div className="panel-heading"><div><h3>Conferência dos produtos</h3><p>Informe o que foi vendido, devolvido ou perdido. O saldo não informado permanece com o parceiro.</p></div></div>
            {availableItems.length ? <div className="table-scroll"><table className="catalog-table"><thead><tr><th>Produto / remessa</th><th>Saldo</th><th>Vendido</th><th>Devolvido</th><th>Perdido</th></tr></thead><tbody>{availableItems.map(i=>{const q=quantities[i.id]||{sold:'0',returned:'0',lost:'0'};return <tr key={i.id}><td><strong>{i.product?.name||'Produto'}</strong><small>{i.remittance?.remittance_code} • {money(Number(i.sale_price))}/un.</small></td><td>{qty(remaining(i))} {i.product?.unit?.code||''}</td><td><input aria-label="Quantidade vendida" type="number" min="0" step="0.0001" value={q.sold} onChange={e=>setQuantities({...quantities,[i.id]:{...q,sold:e.target.value}})}/></td><td><input aria-label="Quantidade devolvida" type="number" min="0" step="0.0001" value={q.returned} onChange={e=>setQuantities({...quantities,[i.id]:{...q,returned:e.target.value}})}/></td><td><input aria-label="Quantidade perdida" type="number" min="0" step="0.0001" value={q.lost} onChange={e=>setQuantities({...quantities,[i.id]:{...q,lost:e.target.value}})}/></td></tr>})}</tbody></table></div>:<div className="catalog-empty">Selecione um parceiro com produtos consignados pendentes de conferência.</div>}
          </div>
          <div className="catalog-form-footer"><span className="muted">O valor líquido será calculado conforme preços e comissão cadastrados na remessa.</span><button className="primary-button" disabled={saving||!availableItems.length}>{saving?'Registrando...':'Registrar acerto'}</button></div>
        </form>
      </div>
      {settlements.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Acerto</th><th>Parceiro</th><th>Venda bruta</th><th>Comissão</th><th>Valor líquido</th><th>Recebido</th><th>Status</th></tr></thead><tbody>{settlements.map(s=><tr key={s.id}><td><strong>{s.settlement_code}</strong><small>{new Date(s.created_at).toLocaleDateString('pt-BR')}</small></td><td>{s.partner?.name||'—'}</td><td>{money(Number(s.gross_sales))}</td><td>{money(Number(s.partner_commission))}</td><td>{money(Number(s.net_amount))}</td><td>{money(Number(s.paid_amount))}</td><td><span className={s.status==='paid'?'status-active':'status-inactive'}>{s.status==='paid'?'Pago':s.status==='partial'?'Parcial':'Em aberto'}</span></td></tr>)}</tbody></table></div>:null}
    </section>}
    <p className="catalog-footnote">O envio para consignação apenas transfere a custódia do estoque. A venda e o valor a receber são reconhecidos no acerto, conforme as quantidades informadas. Devoluções retornam ao estoque próprio após a conferência registrada.</p>
  </div>
}