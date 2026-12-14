import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, Banknote, Check, CircleDollarSign, ClipboardList, LockKeyhole, Plus, RefreshCw, Search, ShoppingBag, Wallet, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Product = { id: string; code: string; name: string; sale_price: number; average_cost: number; unit?: { code: string } | null }
type Location = { id: string; name: string; location_type: string }
type Balance = { product_id: string; stock_location_id: string; quantity_on_hand: number }
type CashSession = { id: string; register_code: string; opening_amount: number; expected_amount: number; status: string; opened_at: string; notes: string | null }
type Sale = { id: string; sale_number: string; status: string; subtotal: number; discount_amount: number; total_amount: number; paid_amount: number; balance_amount: number; payment_status: string; created_at: string; cancellation_reason: string | null }
type SaleLine = { product_id: string; quantity: string; unit_price: string }
type PaymentLine = { payment_method: string; amount: string }
const money = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dateTime = (v: string) => new Date(v).toLocaleString('pt-BR')
const emptyLine = (): SaleLine => ({ product_id: '', quantity: '1', unit_price: '0' })
const methods = [{ value: 'cash', label: 'Dinheiro' }, { value: 'pix', label: 'Pix' }, { value: 'debit_card', label: 'Cartão de débito' }, { value: 'credit_card', label: 'Cartão de crédito' }, { value: 'bank_transfer', label: 'Transferência' }, { value: 'other', label: 'Outro' }]
const paymentLabel: Record<string,string> = { paid: 'Pago', partial: 'Parcial', unpaid: 'Pendente', cancelled: 'Cancelada', completed: 'Concluída' }

export default function SalesModule() {
  const [products, setProducts] = useState<Product[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [balances, setBalances] = useState<Balance[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [session, setSession] = useState<CashSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'pdv'|'history'|'cash'>('pdv')
  const [locationId, setLocationId] = useState('')
  const [lines, setLines] = useState<SaleLine[]>([emptyLine()])
  const [discount, setDiscount] = useState('0')
  const [discountType, setDiscountType] = useState<'amount'|'percent'>('amount')
  const [firstPaymentEdited, setFirstPaymentEdited] = useState(false)
  const [payments, setPayments] = useState<PaymentLine[]>([{ payment_method: 'cash', amount: '0' }])
  const [notes, setNotes] = useState('')
  const [openingAmount, setOpeningAmount] = useState('0')
  const [countedAmount, setCountedAmount] = useState('')
  const [movementType, setMovementType] = useState<'manual_in'|'manual_out'>('manual_in')
  const [movementAmount, setMovementAmount] = useState('')
  const [movementReason, setMovementReason] = useState('')
  const [cancelId, setCancelId] = useState('')
  const [cancelReason, setCancelReason] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) { setError('Não foi possível identificar o usuário conectado.'); setLoading(false); return }
    const { data: member, error: memberError } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).single()
    if (memberError || !member) { setError('Empresa ativa não encontrada para este acesso.'); setLoading(false); return }
    const company = member.company_id as string
    const [productRes, locationRes, balanceRes, sessionRes, salesRes] = await Promise.all([
      supabase.from('products').select('id,code,name,sale_price,average_cost,unit:measure_units(code)').eq('company_id', company).eq('is_active', true).eq('product_type','finished').order('name'),
      supabase.from('stock_locations').select('id,name,location_type').eq('company_id',company).eq('is_active',true).in('location_type',['own','production']).order('name'),
      supabase.from('stock_balances').select('product_id,stock_location_id,quantity_on_hand').eq('company_id',company),
      supabase.from('cash_register_sessions').select('id,register_code,opening_amount,expected_amount,status,opened_at,notes').eq('company_id',company).eq('status','open').maybeSingle(),
      supabase.from('sales').select('id,sale_number,status,subtotal,discount_amount,total_amount,paid_amount,balance_amount,payment_status,created_at,cancellation_reason').eq('company_id',company).order('created_at',{ascending:false}).limit(100)
    ])
    const firstError = productRes.error || locationRes.error || balanceRes.error || sessionRes.error || salesRes.error
    if (firstError) setError(firstError.message)
    else {
      setProducts((productRes.data || []) as unknown as Product[])
      setLocations((locationRes.data || []) as Location[])
      setBalances((balanceRes.data || []) as Balance[])
      setSession((sessionRes.data || null) as CashSession | null)
      setSales((salesRes.data || []) as unknown as Sale[])
      if (!locationId && locationRes.data?.length) setLocationId(locationRes.data.find(l=>l.location_type==='own')?.id || locationRes.data[0].id)
    }
    setLoading(false)
  }, [locationId])

  useEffect(() => { void load() }, [load])

  const stockFor = (productId: string) => balances.filter(b=>b.product_id===productId && b.stock_location_id===locationId).reduce((sum,b)=>sum+Number(b.quantity_on_hand||0),0)
  const subtotal = lines.reduce((sum,line)=>sum+Math.max(0,Number(line.quantity||0))*Math.max(0,Number(line.unit_price||0)),0)
  const discountInput = Math.max(0,Number(discount||0))
  const discountValue = discountType==='percent' ? subtotal*Math.min(100,discountInput)/100 : discountInput
  const total = Math.max(0,subtotal-discountValue)
  const effectivePayments = payments.map((p,i)=>i===0&&!firstPaymentEdited?{...p,amount:total.toFixed(2)}:p)
  const paid = effectivePayments.reduce((sum,p)=>sum+Math.max(0,Number(p.amount||0)),0)
  const balance = Math.max(0,total-paid)
  const cashPayments = effectivePayments.filter(p=>p.payment_method==='cash').reduce((sum,p)=>sum+Math.max(0,Number(p.amount||0)),0)
  const filteredSales = useMemo(()=>sales.filter(s=>[s.sale_number,paymentLabel[s.status]||s.status,paymentLabel[s.payment_status]||s.payment_status].join(' ').toLowerCase().includes(search.toLowerCase())),[sales,search])

  function updateLine(i:number,patch:Partial<SaleLine>) { setLines(old=>old.map((line,index)=>index===i?{...line,...patch}:line)) }
  function selectProduct(i:number,id:string) { const p=products.find(x=>x.id===id); updateLine(i,{product_id:id,unit_price:String(p?.sale_price||0)}) }
  function updatePayment(i:number,patch:Partial<PaymentLine>) { if(i===0&&patch.amount!==undefined)setFirstPaymentEdited(true);setPayments(old=>old.map((p,index)=>index===i?{...p,...patch}:p)) }
  function addPayment() { setPayments(old=>[...old,{payment_method:'pix',amount:balance.toFixed(2)}]) }
  function resetSale() { setLines([emptyLine()]);setDiscount('0');setDiscountType('amount');setPayments([{payment_method:'cash',amount:'0'}]);setFirstPaymentEdited(false);setNotes('') }

  async function openCash(e:FormEvent) {
    e.preventDefault(); if(!supabase)return
    setBusy(true);setError('');setNotice('')
    const {error:rpcError}=await supabase.rpc('open_cash_register',{p_opening_amount:Number(openingAmount||0),p_notes:null})
    setBusy(false)
    if(rpcError){setError(rpcError.message);return}
    setNotice('Caixa aberto. Você já pode registrar vendas.');await load()
  }
  async function saveMovement(e:FormEvent) {
    e.preventDefault();if(!supabase)return
    setBusy(true);setError('');setNotice('')
    const {error:rpcError}=await supabase.rpc('cash_register_manual_movement',{p_movement_type:movementType,p_amount:Number(movementAmount),p_notes:movementReason})
    setBusy(false)
    if(rpcError){setError(rpcError.message);return}
    setMovementAmount('');setMovementReason('');setNotice('Movimentação registrada no caixa.');await load()
  }
  async function closeCash(e:FormEvent) {
    e.preventDefault();if(!supabase||!session)return
    if(!window.confirm('Confirma o fechamento do caixa? Depois disso não será possível registrar novas vendas nesta sessão.'))return
    setBusy(true);setError('');setNotice('')
    const {data,error:rpcError}=await supabase.rpc('close_cash_register',{p_session_id:session.id,p_counted_amount:Number(countedAmount),p_notes:null})
    setBusy(false)
    if(rpcError){setError(rpcError.message);return}
    const result=data as {expected_amount:number;counted_amount:number;difference_amount:number}
    setNotice('Caixa fechado. Valor esperado: '+money(result.expected_amount)+' • Diferença: '+money(result.difference_amount))
    setCountedAmount('');await load()
  }
  async function finalizeSale(e:FormEvent) {
    e.preventDefault();if(!supabase||!session)return
    if(!lines.length||lines.some(l=>!l.product_id||Number(l.quantity)<=0||Number(l.unit_price)<=0)){setError('Confira os produtos, quantidades e preços da venda.');return}
    if(discountType==='percent'&&discountInput>100){setError('O desconto percentual não pode ultrapassar 100%.');return}
    if(discountValue>subtotal){setError('O desconto não pode ser maior que o subtotal.');return}
    if(paid>total){setError('Os pagamentos não podem superar o total da venda.');return}
    for(const line of lines){if(stockFor(line.product_id)<Number(line.quantity)){const p=products.find(x=>x.id===line.product_id);setError('Estoque insuficiente para '+(p?.name||'o produto')+'. Disponível: '+stockFor(line.product_id));return}}
    setBusy(true);setError('');setNotice('')
    const payload=lines.map(l=>({product_id:l.product_id,quantity:Number(l.quantity),unit_price:Number(l.unit_price)}))
    const paymentPayload=payments.filter(p=>Number(p.amount)>0).map(p=>({payment_method:p.payment_method,amount:Number(p.amount)}))
    const {data,error:rpcError}=await supabase.rpc('finalize_sale',{p_stock_location_id:locationId,p_items:payload,p_payments:paymentPayload,p_discount_amount:discountValue,p_notes:notes||null})
    setBusy(false)
    if(rpcError){setError(rpcError.message);return}
    const result=data as {sale_number:string;total_amount:number;balance_amount:number}
    setNotice('Venda '+result.sale_number+' concluída. Total: '+money(result.total_amount)+(result.balance_amount>0?' • Saldo pendente: '+money(result.balance_amount):''))
    resetSale();await load()
  }
  async function cancelSale(e:FormEvent) {
    e.preventDefault();if(!supabase||!cancelId)return
    setBusy(true);setError('');setNotice('')
    const {error:rpcError}=await supabase.rpc('cancel_sale',{p_sale_id:cancelId,p_reason:cancelReason})
    setBusy(false)
    if(rpcError){setError(rpcError.message);return}
    setCancelId('');setCancelReason('');setNotice('Venda cancelada. O estoque foi estornado e a devolução em dinheiro foi registrada quando aplicável.');await load()
  }

  return <div className="sales-module">
    <div className="welcome-row"><div><p className="eyebrow">OPERAÇÃO • PDV</p><h1>Vendas e caixa</h1><p className="muted">Registre vendas, acompanhe recebimentos e controle a movimentação do caixa.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
    <div className="sales-tabs">
      <button className={tab==='pdv'?'active':''} onClick={()=>setTab('pdv')}><ShoppingBag size={15}/> PDV / Nova venda</button>
      <button className={tab==='history'?'active':''} onClick={()=>setTab('history')}><ClipboardList size={15}/> Histórico de vendas</button>
      <button className={tab==='cash'?'active':''} onClick={()=>setTab('cash')}><Wallet size={15}/> Controle de caixa</button>
    </div>
    {error&&<div className="catalog-error"><AlertCircle size={16}/>{error}</div>}
    {notice&&<div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    {loading?<div className="catalog-empty">Carregando vendas e caixa...</div>:!session&&tab!=='history'?<section className="sales-open-card"><div className="sales-open-icon"><LockKeyhole size={23}/></div><div><h2>Caixa fechado</h2><p>Abra o caixa para iniciar as vendas e registrar movimentações.</p></div><form onSubmit={openCash}><label>Valor inicial em dinheiro (R$)<input type="number" min="0" step="0.01" value={openingAmount} onChange={e=>setOpeningAmount(e.target.value)}/></label><button className="primary-button" disabled={busy}>{busy?'Abrindo...':'Abrir caixa'}</button></form></section>:null}
    {!loading&&session&&<div className="sales-session-strip"><div><span className="session-dot"/> <strong>{session.register_code}</strong><small>Aberto em {dateTime(session.opened_at)}</small></div><div><span>Saldo esperado em dinheiro</span><strong>{money(session.expected_amount)}</strong></div><div><span>Fundo de abertura</span><strong>{money(session.opening_amount)}</strong></div></div>}
    {!loading&&tab==='pdv'&&session&&<form className="sales-workspace" onSubmit={finalizeSale}>
      <section className="sales-products-panel">
        <div className="sales-panel-heading"><div><h2>Itens da venda</h2><p>Selecione os produtos acabados disponíveis no estoque.</p></div><span>{lines.length} {lines.length===1?'item':'itens'}</span></div>
        <label className="sales-location">Local de saída<select value={locationId} onChange={e=>setLocationId(e.target.value)}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        {lines.map((line,i)=>{const p=products.find(x=>x.id===line.product_id);return <div className="sales-line-card" key={i}>
          <div className="sales-line-top"><strong>Produto {i+1}</strong><button type="button" className="table-icon-button" disabled={lines.length===1} onClick={()=>setLines(old=>old.filter((_,index)=>index!==i))}><X size={15}/></button></div>
          <div className="sales-line-grid"><label className="sales-product-select">Produto<select required value={line.product_id} onChange={e=>selectProduct(i,e.target.value)}><option value="">Selecione um produto</option>{products.filter(prod=>stockFor(prod.id)>0).map(prod=><option key={prod.id} value={prod.id}>{prod.code} — {prod.name} · {stockFor(prod.id).toLocaleString('pt-BR',{maximumFractionDigits: 6})} disponível</option>)}</select></label>
          <label>Quantidade<input required type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={e=>updateLine(i,{quantity:e.target.value})}/></label>
          <label>Preço unitário (R$)<input required type="number" min="0.01" step="0.01" value={line.unit_price} onChange={e=>updateLine(i,{unit_price:e.target.value})}/></label></div>
          {p&&<div className="sales-stock-info"><span>Disponível: <strong>{stockFor(p.id).toLocaleString('pt-BR',{maximumFractionDigits: 6})} {p.unit?.code||''}</strong></span><span>Subtotal: <strong>{money(Number(line.quantity||0)*Number(line.unit_price||0))}</strong></span></div>}
        </div>})}
        <button type="button" className="secondary-button" onClick={()=>setLines(old=>[...old,emptyLine()])}><Plus size={14}/> Adicionar produto</button>
        <label className="sales-notes">Observações da venda<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Opcional"/></label>
      </section>
      <aside className="sales-checkout-panel">
        <div className="sales-panel-heading"><div><h2>Resumo e pagamento</h2><p>Informe o desconto e os recebimentos.</p></div><CircleDollarSign size={20}/></div>
        <div className="sales-total-row"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
        <div className="sales-discount"><label>Desconto</label><div className="sales-discount-controls"><select aria-label="Tipo de desconto" value={discountType} onChange={e=>setDiscountType(e.target.value as 'amount'|'percent')}><option value="amount">Valor (R$)</option><option value="percent">Percentual (%)</option></select><input aria-label={discountType==='percent'?'Desconto percentual':'Desconto em reais'} type="number" min="0" max={discountType==='percent'?100:undefined} step={discountType==='percent'?'0.1':'0.01'} value={discount} onChange={e=>setDiscount(e.target.value)}/></div><small>Desconto aplicado: {money(discountValue)}</small></div>
        <div className="sales-total-row grand"><span>Total da venda</span><strong>{money(total)}</strong></div>
        <div className="sales-payments-heading"><strong>Pagamentos</strong><button type="button" className="text-action" onClick={addPayment}><Plus size={13}/> Adicionar</button></div>
        {effectivePayments.map((p,i)=><div className="sales-payment-line" key={i}><select value={p.payment_method} onChange={e=>updatePayment(i,{payment_method:e.target.value})}>{methods.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select><input type="number" min="0" step="0.01" value={p.amount} onChange={e=>updatePayment(i,{amount:e.target.value})} aria-label="Valor do pagamento"/><button type="button" className="table-icon-button" disabled={payments.length===1} onClick={()=>setPayments(old=>old.filter((_,index)=>index!==i))}><X size={14}/></button></div>)}
        <div className="sales-payment-summary"><div><span>Recebido</span><strong>{money(paid)}</strong></div><div><span>Saldo pendente</span><strong>{money(balance)}</strong></div></div>
        {cashPayments>0&&<p className="sales-cash-hint"><Banknote size={14}/> {money(cashPayments)} em dinheiro será somado ao caixa.</p>}
        <button className="primary-button sales-finish" disabled={busy||!locationId||!lines.some(l=>l.product_id)}>{busy?'Processando venda...':'Concluir venda'}</button>
        <button type="button" className="text-action sales-clear" onClick={resetSale}>Limpar venda</button>
      </aside>
    </form>}
    {!loading&&tab==='history'&&<section className="sales-history-card">
      <div className="sales-panel-heading"><div><h2>Histórico de vendas</h2><p>Últimas 100 vendas registradas, incluindo cancelamentos.</p></div><label className="catalog-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar venda..."/></label></div>
      {filteredSales.length?<div className="table-scroll"><table className="catalog-table"><thead><tr><th>Venda</th><th>Data</th><th>Total</th><th>Recebido</th><th>Saldo</th><th>Pagamento</th><th>Status</th><th>Ação</th></tr></thead><tbody>{filteredSales.map(s=><tr key={s.id}><td><strong>{s.sale_number}</strong></td><td>{dateTime(s.created_at)}</td><td>{money(s.total_amount)}</td><td>{money(s.paid_amount)}</td><td>{money(s.balance_amount)}</td><td>{paymentLabel[s.payment_status]||s.payment_status}</td><td><span className={'status-pill '+(s.status==='cancelled'?'cancelled':'received')}>{paymentLabel[s.status]||s.status}</span></td><td>{s.status==='completed'?<button className="table-icon-button" title="Cancelar venda" onClick={()=>{setCancelId(s.id);setCancelReason('')}}><X size={15}/></button>:<span className="muted">—</span>}</td></tr>)}</tbody></table></div>:<div className="catalog-empty">Nenhuma venda encontrada.</div>}
    </section>}
    {!loading&&tab==='cash'&&<section className="cash-management-grid">
      {session?<><div className="cash-management-card"><div className="sales-panel-heading"><div><h2>Movimentação manual</h2><p>Registre entradas ou saídas que não sejam pagamentos de vendas.</p></div><Banknote size={20}/></div><form onSubmit={saveMovement}><label>Tipo<select value={movementType} onChange={e=>setMovementType(e.target.value as 'manual_in'|'manual_out')}><option value="manual_in">Entrada</option><option value="manual_out">Saída</option></select></label><label>Valor (R$)<input required type="number" min="0.01" step="0.01" value={movementAmount} onChange={e=>setMovementAmount(e.target.value)}/></label><label>Justificativa *<textarea required rows={3} value={movementReason} onChange={e=>setMovementReason(e.target.value)} placeholder="Descreva o motivo"/></label><button className="primary-button" disabled={busy}>Registrar movimentação</button></form></div><div className="cash-management-card"><div className="sales-panel-heading"><div><h2>Fechar caixa</h2><p>Conte o dinheiro físico e compare com o saldo esperado.</p></div><LockKeyhole size={20}/></div><div className="cash-expected"><span>Saldo esperado</span><strong>{money(session.expected_amount)}</strong></div><form onSubmit={closeCash}><label>Valor contado (R$)<input required type="number" min="0" step="0.01" value={countedAmount} onChange={e=>setCountedAmount(e.target.value)}/></label><p className="cash-difference">Diferença: <strong>{money(Number(countedAmount||0)-Number(session.expected_amount||0))}</strong></p><button className="danger-button" disabled={busy||countedAmount==='' }>Fechar caixa</button></form></div></>:<div className="cash-management-card"><div className="sales-panel-heading"><div><h2>Nenhum caixa aberto</h2><p>Abra um caixa na aba PDV para iniciar uma nova sessão.</p></div><LockKeyhole size={20}/></div><button className="primary-button" onClick={()=>setTab('pdv')}>Ir para o PDV</button></div>}
    </section>}
    {cancelId&&<div className="modal-backdrop" role="presentation"><section className="confirm-modal" role="dialog" aria-modal="true"><button className="modal-close" onClick={()=>setCancelId('')}><X size={18}/></button><p className="danger-eyebrow">CANCELAMENTO DE VENDA</p><h2>Confirmar cancelamento?</h2><p className="modal-description">O estoque será estornado para os lotes originais. Valores recebidos em dinheiro serão registrados como saída no caixa aberto.</p><form onSubmit={cancelSale}><label className="confirm-label">Motivo do cancelamento *<textarea required rows={3} value={cancelReason} onChange={e=>setCancelReason(e.target.value)} placeholder="Informe o motivo"/></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={()=>setCancelId('')}>Voltar</button><button className="danger-button" disabled={busy||!cancelReason.trim()}>{busy?'Cancelando...':'Confirmar cancelamento'}</button></div></form></section></div>}
  </div>
}
