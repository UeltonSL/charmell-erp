import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, CalendarDays,
  CheckCircle2, Clock3, Factory, PackagePlus, RefreshCw, ShoppingBag, Store,
  Truck, Wallet, type LucideIcon,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import './DashboardModule.css'

type Period = 'today' | '7d' | 'month' | '30d' | 'year' | 'custom'
type Product = { id: string; name: string; code: string | null; product_type: string; minimum_stock: number; unit?: { code: string } | null }
type Balance = { product_id: string; stock_location_id: string; quantity_on_hand: number; expiration_date: string | null; lot_code: string | null }
type FinancialEntry = { id: string; direction: 'income' | 'expense'; is_cancelled: boolean }
type Payment = { id: string; financial_entry_id: string; amount: number; paid_at: string }
type Sale = { id: string; sale_number: string; total_amount: number; created_at: string; status: string }
type ProductionOrder = { id: string; batch_code: string; produced_quantity: number | null; status: string; created_at: string; completed_at: string | null; product?: { name: string } | null }
type Movement = { id: string; movement_type: string; quantity_delta: number; created_at: string; product?: { name: string } | null }
type ActivityRow = { id: string; title: string; detail: string; date: string; icon: LucideIcon; tone: string }
type ChartPoint = { label: string; income: number; expense: number }

const money = (value: number) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const quantity = (value: number) => Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const isoDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
const today = () => isoDate(new Date())
const dateDaysAgo = (days: number) => { const date = new Date(); date.setDate(date.getDate() - days); return isoDate(date) }
const nextDate = (value: string) => { const date = new Date(value + 'T12:00:00'); date.setDate(date.getDate() + 1); return isoDate(date) }
const monthStart = () => { const date = new Date(); date.setDate(1); return isoDate(date) }
const yearStart = () => { const date = new Date(); date.setMonth(0, 1); return isoDate(date) }
const dateLabel = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString('pt-BR')
const movementLabel: Record<string, string> = {
  purchase_receipt: 'Entrada de compra', production_consumption: 'Consumo na produção',
  production_output: 'Entrada da produção', sale: 'Venda', consignment_out: 'Envio para consignação',
  consignment_return: 'Retorno de consignação', adjustment_in: 'Ajuste de entrada',
  adjustment_out: 'Ajuste de saída', transfer_in: 'Transferência recebida',
  transfer_out: 'Transferência enviada', waste: 'Perda / descarte', return: 'Devolução',
}

function rangeFor(period: Period, customFrom: string, customTo: string) {
  if (period === 'today') return { from: today(), to: today() }
  if (period === '7d') return { from: dateDaysAgo(6), to: today() }
  if (period === '30d') return { from: dateDaysAgo(29), to: today() }
  if (period === 'year') return { from: yearStart(), to: today() }
  if (period === 'custom') return { from: customFrom || monthStart(), to: customTo || today() }
  return { from: monthStart(), to: today() }
}

export default function DashboardModule({ onNavigate }: { onNavigate: (section: string) => void }) {
  const [period, setPeriod] = useState<Period>('month')
  const [customFrom, setCustomFrom] = useState(monthStart())
  const [customTo, setCustomTo] = useState(today())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [entries, setEntries] = useState<FinancialEntry[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [balances, setBalances] = useState<Balance[]>([])
  const [locations, setLocations] = useState<{ id: string; location_type: string }[]>([])
  const [orders, setOrders] = useState<ProductionOrder[]>([])
  const [settlements, setSettlements] = useState<{ id: string; net_amount: number; paid_amount: number; status: string }[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [openCash, setOpenCash] = useState(0)

  const range = useMemo(() => rangeFor(period, customFrom, customTo), [period, customFrom, customTo])

  const load = useCallback(async (silent = false) => {
    if (!supabase) { setError('Conexão com o banco de dados não configurada.'); setLoading(false); return }
    if (silent) setRefreshing(true)
    else setLoading(true)
    setError('')
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      setError('Não foi possível identificar o usuário conectado.')
      setLoading(false); setRefreshing(false); return
    }
    const { data: member, error: memberError } = await supabase.from('company_members')
      .select('company_id').eq('user_id', userData.user.id).eq('is_active', true).single()
    if (memberError || !member) {
      setError('Empresa ativa não encontrada para este acesso.')
      setLoading(false); setRefreshing(false); return
    }
    const cid = member.company_id as string
    const [entryRes, paymentRes, saleRes, productRes, balanceRes, locationRes, orderRes, settlementRes, movementRes, cashRes] = await Promise.all([
      supabase.from('financial_entries').select('id,direction,is_cancelled').eq('company_id', cid),
      supabase.from('financial_payments').select('id,financial_entry_id,amount,paid_at').eq('company_id', cid).gte('paid_at', range.from).lte('paid_at', range.to).order('paid_at', { ascending: false }),
      supabase.from('sales').select('id,sale_number,total_amount,created_at,status').eq('company_id', cid).gte('created_at', range.from + 'T00:00:00').lt('created_at', nextDate(range.to) + 'T00:00:00').is('cancelled_at', null).order('created_at', { ascending: false }),
      supabase.from('products').select('id,name,code,product_type,minimum_stock,unit:measure_units(code)').eq('company_id', cid).eq('is_active', true).order('name'),
      supabase.from('stock_balances').select('product_id,stock_location_id,quantity_on_hand,expiration_date,lot_code').eq('company_id', cid),
      supabase.from('stock_locations').select('id,location_type').eq('company_id', cid).eq('is_active', true),
      supabase.from('production_orders').select('id,batch_code,produced_quantity,status,created_at,completed_at,product:products(name)').eq('company_id', cid).order('created_at', { ascending: false }),
      supabase.from('consignment_settlements').select('id,net_amount,paid_amount,status').eq('company_id', cid).in('status', ['open', 'partial']),
      supabase.from('stock_movements').select('id,movement_type,quantity_delta,created_at,product:products(name)').eq('company_id', cid).order('created_at', { ascending: false }).limit(20),
      supabase.from('cash_register_sessions').select('id,status').eq('company_id', cid).eq('status', 'open'),
    ])
    const firstError = entryRes.error || paymentRes.error || saleRes.error || productRes.error || balanceRes.error || locationRes.error || orderRes.error || settlementRes.error || movementRes.error || cashRes.error
    if (firstError) {
      setError(firstError.message || 'Não foi possível carregar os indicadores.')
    } else {
      setEntries((entryRes.data || []) as FinancialEntry[])
      setPayments((paymentRes.data || []) as Payment[])
      setSales((saleRes.data || []) as unknown as Sale[])
      setProducts((productRes.data || []) as unknown as Product[])
      setBalances((balanceRes.data || []) as Balance[])
      setLocations((locationRes.data || []) as { id: string; location_type: string }[])
      setOrders((orderRes.data || []) as unknown as ProductionOrder[])
      setSettlements((settlementRes.data || []) as { id: string; net_amount: number; paid_amount: number; status: string }[])
      setMovements((movementRes.data || []) as unknown as Movement[])
      setOpenCash((cashRes.data || []).length)
    }
    setLoading(false); setRefreshing(false)
  }, [range.from, range.to])

  useEffect(() => { void load() }, [load])

  const entryMap = useMemo(() => new Map(entries.map(entry => [entry.id, entry])), [entries])
  const financialTotals = useMemo(() => payments.reduce((totals, payment) => {
    const entry = entryMap.get(payment.financial_entry_id)
    if (!entry || entry.is_cancelled) return totals
    if (entry.direction === 'income') totals.income += Number(payment.amount || 0)
    else totals.expense += Number(payment.amount || 0)
    return totals
  }, { income: 0, expense: 0 }), [payments, entryMap])

  const ownLocationIds = useMemo(() => new Set(locations.filter(location => location.location_type !== 'partner').map(location => location.id)), [locations])
  const stockSummary = useMemo(() => {
    const productRows = products.map(product => {
      const rows = balances.filter(balance => balance.product_id === product.id && ownLocationIds.has(balance.stock_location_id))
      return { product, quantity: rows.reduce((sum, row) => sum + Number(row.quantity_on_hand || 0), 0) }
    })
    const low = productRows.filter(row => Number(row.product.minimum_stock || 0) > 0 && row.quantity <= Number(row.product.minimum_stock || 0))
    const now = today()
    const horizon = new Date(); horizon.setDate(horizon.getDate() + 30)
    const horizonDate = isoDate(horizon)
    const expiry = balances.filter(row => ownLocationIds.has(row.stock_location_id) && Number(row.quantity_on_hand) > 0 && row.expiration_date && row.expiration_date <= horizonDate)
      .map(row => ({ ...row, product: products.find(product => product.id === row.product_id) }))
      .filter(row => row.product)
      .sort((a, b) => (a.expiration_date || '').localeCompare(b.expiration_date || ''))
    const expired = expiry.filter(row => (row.expiration_date || '') < now)
    const nearExpiry = expiry.filter(row => (row.expiration_date || '') >= now)
    return { low, expired, nearExpiry }
  }, [products, balances, ownLocationIds])

  const production = useMemo(() => {
    const completed = orders.filter(order => order.status === 'completed' && order.completed_at && order.completed_at.slice(0, 10) >= range.from && order.completed_at.slice(0, 10) <= range.to)
    return { completedCount: completed.length, produced: completed.reduce((sum, order) => sum + Number(order.produced_quantity || 0), 0), pending: orders.filter(order => order.status === 'draft').length }
  }, [orders, range.from, range.to])

  const pendingConsignment = useMemo(() => ({
    count: settlements.length,
    amount: settlements.reduce((sum, item) => sum + Math.max(0, Number(item.net_amount || 0) - Number(item.paid_amount || 0)), 0),
  }), [settlements])

  const chart = useMemo<ChartPoint[]>(() => {
    const fromDate = new Date(range.from + 'T12:00:00')
    const toDate = new Date(range.to + 'T12:00:00')
    const span = Math.max(1, Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1)
    const groupByMonth = span > 45
    const includeYear = span > 365
    const buckets = new Map<string, ChartPoint>()
    const cursor = new Date(fromDate)
    if (groupByMonth) cursor.setDate(1)

    while (cursor <= toDate) {
      const key = groupByMonth
        ? cursor.getFullYear() + '-' + String(cursor.getMonth() + 1).padStart(2, '0')
        : isoDate(cursor)
      const label = groupByMonth
        ? cursor.toLocaleDateString('pt-BR', includeYear ? { month: 'short', year: '2-digit' } : { month: 'short' }).replace('.', '')
        : cursor.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      if (!buckets.has(key)) buckets.set(key, { label, income: 0, expense: 0 })
      if (groupByMonth) cursor.setMonth(cursor.getMonth() + 1)
      else cursor.setDate(cursor.getDate() + 1)
    }

    payments.forEach(payment => {
      const date = new Date(payment.paid_at + 'T12:00:00')
      const key = groupByMonth
        ? date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0')
        : payment.paid_at
      const bucket = buckets.get(key)
      const entry = entryMap.get(payment.financial_entry_id)
      if (!bucket || !entry || entry.is_cancelled) return
      if (entry.direction === 'income') bucket.income += Number(payment.amount || 0)
      else bucket.expense += Number(payment.amount || 0)
    })
    return [...buckets.values()]
  }, [payments, entryMap, range.from, range.to])

  const activity = useMemo<ActivityRow[]>(() => {
    const rows: ActivityRow[] = [
      ...sales.slice(0, 8).map(sale => ({ id: 'sale-' + sale.id, title: 'Venda ' + sale.sale_number, detail: money(Number(sale.total_amount)), date: sale.created_at, icon: ShoppingBag, tone: 'green' })),
      ...orders.slice(0, 8).map(order => ({ id: 'prod-' + order.id, title: order.status === 'completed' ? 'Produção concluída' : 'Produção em aberto', detail: (order.product?.name || order.batch_code) + ' · ' + quantity(Number(order.produced_quantity || 0)) + ' un.', date: order.completed_at || order.created_at, icon: Factory, tone: 'blue' })),
      ...movements.slice(0, 8).map(movement => ({ id: 'move-' + movement.id, title: movementLabel[movement.movement_type] || movement.movement_type, detail: (movement.product?.name || 'Produto') + ' · ' + (Number(movement.quantity_delta) > 0 ? '+' : '') + quantity(Number(movement.quantity_delta)), date: movement.created_at, icon: Boxes, tone: 'orange' })),
    ]
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7)
  }, [sales, orders, movements])

  const maxChart = Math.max(1, ...chart.flatMap(point => [point.income, point.expense]))
  const expiredCount = stockSummary.expired.length
  const periodLabel = period === 'today' ? 'Hoje' : period === '7d' ? 'Últimos 7 dias' : period === '30d' ? 'Últimos 30 dias' : period === 'year' ? 'Este ano' : period === 'custom' ? 'Período personalizado' : 'Este mês'

  return <div className="dashboard-module">
    <div className="welcome-row">
      <div><p className="eyebrow">CHARMELL GASTRONOMIA • PAINEL DE GESTÃO</p><h1>Visão geral</h1><p className="muted">Acompanhe os principais indicadores da sua operação.</p></div>
      <button className="secondary-button" onClick={() => void load(true)} disabled={loading || refreshing}><RefreshCw size={14} className={refreshing ? 'dashboard-spin' : ''}/> Atualizar</button>
    </div>
    <div className="dashboard-toolbar">
      <div className="dashboard-periods" role="group" aria-label="Período dos indicadores">
        {([['today', 'Hoje'], ['7d', '7 dias'], ['month', 'Este mês'], ['30d', '30 dias'], ['year', 'Este ano'], ['custom', 'Personalizado']] as [Period, string][]).map(([value, label]) =>
          <button key={value} className={period === value ? 'active' : ''} onClick={() => setPeriod(value)}>{label}</button>
        )}
      </div>
      {period === 'custom' && <div className="dashboard-custom-dates"><label>De <input type="date" value={customFrom} max={customTo} onChange={event => setCustomFrom(event.target.value)}/></label><label>Até <input type="date" value={customTo} min={customFrom} onChange={event => setCustomTo(event.target.value)}/></label></div>}
      <span className="dashboard-range"><CalendarDays size={14}/>{dateLabel(range.from)} — {dateLabel(range.to)}</span>
    </div>
    {error && <div className="dashboard-error"><AlertTriangle size={16}/>{error}</div>}
    {loading ? <div className="dashboard-loading">Carregando indicadores da Charmell...</div> : <>
      <div className="dashboard-section-title"><div><h2>Resumo do negócio</h2><p>{periodLabel} · dados registrados no sistema</p></div><span className="dashboard-live"><span/> Dados atualizados</span></div>
      <div className="metrics-grid">
        <Metric icon={ArrowUpRight} label="Receitas recebidas" value={money(financialTotals.income)} note="Pagamentos recebidos no período" tone="green"/>
        <Metric icon={ShoppingBag} label="Vendas realizadas" value={String(sales.length)} note="Vendas não canceladas no período" tone="blue"/>
        <Metric icon={ArrowDownRight} label="Despesas pagas" value={money(financialTotals.expense)} note="Pagamentos efetuados no período" tone="orange"/>
        <Metric icon={Wallet} label="Resultado financeiro" value={money(financialTotals.income - financialTotals.expense)} note="Receitas recebidas menos despesas pagas" tone="purple"/>
      </div>
      <div className="dashboard-grid">
        <section className="panel dashboard-chart-panel">
          <div className="panel-heading"><div><h3>Fluxo financeiro</h3><p>Valores efetivamente recebidos e pagos</p></div><span className="panel-chip">{periodLabel}</span></div>
          <div className="dashboard-chart-legend"><span><i className="income-dot"/> Entradas</span><span><i className="expense-dot"/> Saídas</span></div>
          <div className="dashboard-chart">
            {chart.map((point, index) => <div className="dashboard-chart-column" key={index} title={point.label + ' · Entradas: ' + money(point.income) + ' · Saídas: ' + money(point.expense)}>
              <div className="dashboard-bars"><i className="income-bar" style={{ height: Math.max(point.income ? 4 : 0, point.income / maxChart * 100) + '%' }}/><i className="expense-bar" style={{ height: Math.max(point.expense ? 4 : 0, point.expense / maxChart * 100) + '%' }}/></div>
              <small>{point.label}</small>
            </div>)}
            {!chart.length && <div className="dashboard-empty">Sem movimentações financeiras neste período.</div>}
          </div>
        </section>
        <section className="panel dashboard-shortcuts">
          <div className="panel-heading"><div><h3>Acesso rápido</h3><p>Atalhos para tarefas frequentes</p></div></div>
          <Quick icon={PackagePlus} label="Cadastrar produto" onClick={() => onNavigate('Produtos')}/>
          <Quick icon={Truck} label="Registrar compra" onClick={() => onNavigate('Compras')}/>
          <Quick icon={Factory} label="Nova produção" onClick={() => onNavigate('Produção')}/>
          <Quick icon={Store} label="Enviar consignação" onClick={() => onNavigate('Consignação')}/>
        </section>
      </div>
      <div className="dashboard-insight-grid">
        <section className="panel dashboard-insight-card">
          <div className="panel-heading"><div><h3>Estoque em atenção</h3><p>Itens que precisam de acompanhamento</p></div><button className="text-action" onClick={() => onNavigate('Estoque')}>Ver estoque <ArrowUpRight size={14}/></button></div>
          <div className="dashboard-stat-line"><span><AlertTriangle size={15}/> Abaixo do mínimo</span><strong>{stockSummary.low.length}</strong></div>
          <div className="dashboard-stat-line"><span><Clock3 size={15}/> Próximos do vencimento (30 dias)</span><strong>{stockSummary.nearExpiry.length}</strong></div>
          <div className="dashboard-stat-line danger"><span><AlertTriangle size={15}/> Lotes vencidos</span><strong>{expiredCount}</strong></div>
          <div className="dashboard-alert-list">
            {stockSummary.low.slice(0, 3).map(row => <div key={row.product.id}><span>{row.product.name}</span><b>{quantity(row.quantity)} / mín. {quantity(Number(row.product.minimum_stock))} {row.product.unit?.code || ''}</b></div>)}
            {stockSummary.expired.slice(0, 2).map(row => <div key={row.lot_code + row.product_id}><span>{row.product?.name || 'Produto'} · lote {row.lot_code || '—'}</span><b>Vencido em {row.expiration_date ? dateLabel(row.expiration_date) : '—'}</b></div>)}
            {!stockSummary.low.length && !stockSummary.expired.length && !stockSummary.nearExpiry.length && <p className="dashboard-empty-inline"><CheckCircle2 size={15}/> Nenhum alerta de estoque no momento.</p>}
          </div>
        </section>
        <section className="panel dashboard-insight-card">
          <div className="panel-heading"><div><h3>Operação</h3><p>Produção e consignação</p></div></div>
          <div className="dashboard-operation-grid">
            <div><span><Factory size={15}/> Produções concluídas</span><strong>{production.completedCount}</strong><small>{quantity(production.produced)} unidades produzidas</small></div>
            <div><span><Clock3 size={15}/> Produções em aberto</span><strong>{production.pending}</strong><small>Ordens aguardando conclusão</small></div>
            <div><span><Store size={15}/> Acertos pendentes</span><strong>{pendingConsignment.count}</strong><small>{money(pendingConsignment.amount)} a receber</small></div>
            <div><span><Wallet size={15}/> Caixa aberto</span><strong>{openCash}</strong><small>{openCash ? 'Sessão de caixa em andamento' : 'Nenhuma sessão aberta'}</small></div>
          </div>
          <button className="text-action dashboard-consignment-link" onClick={() => onNavigate('Consignação')}>Acompanhar consignações <ArrowUpRight size={14}/></button>
        </section>
      </div>
      <section className="panel dashboard-activity-panel">
        <div className="panel-heading"><div><h3>Atividade recente</h3><p>Últimas vendas, produções e movimentações de estoque</p></div><button className="text-action" onClick={() => onNavigate('Relatórios')}>Ver relatórios <ArrowUpRight size={14}/></button></div>
        {activity.length ? <div className="dashboard-activity-list">{activity.map(row => {
          const Icon = row.icon
          return <div className="dashboard-activity-row" key={row.id}><span className={'dashboard-activity-icon ' + row.tone}><Icon size={15}/></span><div><strong>{row.title}</strong><small>{row.detail}</small></div><time>{new Date(row.date).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time></div>
        })}</div> : <div className="dashboard-empty">Ainda não há movimentações recentes.</div>}
      </section>
    </>}
  </div>
}

function Metric({ icon: Icon, label, value, note, tone }: { icon: LucideIcon; label: string; value: string; note: string; tone: string }) {
  return <section className="metric-card"><div className="metric-top"><span>{label}</span><div className={'metric-icon ' + tone}><Icon size={18}/></div></div><strong>{value}</strong><small>{note}</small></section>
}
function Quick({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return <button className="quick-link" onClick={onClick}><span><Icon size={17}/></span>{label}<ArrowUpRight size={14}/></button>
}
