import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  AlertTriangle, ArrowUpRight, Boxes, CalendarDays, ChevronDown, CircleHelp,
  ClipboardList, Factory, FileText, LayoutDashboard, LogOut, Menu, Package,
  Search, Settings, ShoppingBag, ShoppingCart, Store, Wallet, X, RefreshCw,
  ShieldAlert, ShieldCheck, Truck,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { ProductsModule, SuppliersModule } from './modules/CatalogModule'
import PurchasesModule from './modules/PurchasesModule'
import RecipesModule from './modules/RecipesModule'
import ProductionModule from './modules/ProductionModule'
import ConsignmentModule from './modules/ConsignmentModule'
import PartnersModule from './modules/PartnersModule'
import SalesModule from './modules/SalesModule'
import DirectSalesModule from './modules/DirectSalesModule'
import OrdersModule from './modules/OrdersModule'
import FinanceModule from './modules/FinanceModule'
import ReportsModule from './modules/ReportsModule'
import StockModule from './modules/StockModule'
import DashboardModule from './modules/DashboardModule'
import CompanySettings from './modules/CompanySettings'
import UserAccessSettings from './modules/UserAccessSettings'
import SystemPreferencesSettings from './modules/SystemPreferencesSettings'
import BackupRestoreSettings from './modules/BackupRestoreSettings'

type Section = { label: string; icon: LucideIcon; group: string }
const sections: Section[] = [
  { label: 'Visão geral', icon: LayoutDashboard, group: 'Principal' },
  { label: 'Compras', icon: ShoppingCart, group: 'Comercial' },
  { label: 'Vendas', icon: ShoppingBag, group: 'Comercial' },
  { label: 'Venda direta', icon: ShoppingBag, group: 'Comercial' },
  { label: 'Encomendas', icon: ClipboardList, group: 'Comercial' },
  { label: 'Consignação', icon: Store, group: 'Comercial' },
  { label: 'Financeiro', icon: Wallet, group: 'Comercial' },
  { label: 'Produtos', icon: Package, group: 'Cadastros' },
  { label: 'Fornecedores', icon: Truck, group: 'Cadastros' },
  { label: 'Parceiros', icon: Store, group: 'Cadastros' },
  { label: 'Fichas técnicas', icon: ClipboardList, group: 'Cadastros' },
  { label: 'Estoque', icon: Boxes, group: 'Produção' },
  { label: 'Produção', icon: Factory, group: 'Produção' },
  { label: 'Relatórios', icon: FileText, group: 'Sistema' },
  { label: 'Configurações', icon: Settings, group: 'Sistema' },
]

function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) setError(authError.message)
    else onLogin()
    setBusy(false)
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="brand-mark large">ch</div>
        <p className="eyebrow">CHARMELL GASTRONOMIA</p>
        <h1>Bem-vindo de volta</h1>
        <p className="muted">Entre para acessar o painel de gestão.</p>
        {!isSupabaseConfigured ? (
          <div className="setup-notice">
            <AlertTriangle size={19} />
            <div><strong>Conexão ainda não configurada</strong><p>Precisamos conectar o projeto Supabase para habilitar o acesso seguro. Nenhum dado de demonstração será apresentado como real.</p></div>
          </div>
        ) : (
          <form onSubmit={submit} className="login-form">
            <label>E-mail<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" /></label>
            <label>Senha<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Sua senha" /></label>
            {error && <p className="form-error">{error}</p>}
            <button className="primary-button full" disabled={busy}>{busy ? 'Entrando...' : 'Entrar no sistema'}</button>
          </form>
        )}
        <p className="login-foot">Acesso protegido • Charmell ERP</p>
      </section>
    </main>
  )
}

function App() {
  const [session, setSession] = useState<boolean | null>(null)
  const [active, setActive] = useState('Visão geral')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [stockAlertLevel, setStockAlertLevel] = useState<'none' | 'warning' | 'critical'>('none')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [datePreferences, setDatePreferences] = useState({ timezone: 'America/Sao_Paulo', dateFormat: 'DD/MM/YYYY' })
  const [settingsRevision, setSettingsRevision] = useState(0)
  const handlePreferencesChange = useCallback((preferences: { theme: 'light' | 'dark'; timezone: string; date_format: string }) => {
    setTheme(preferences.theme)
    setDatePreferences({ timezone: preferences.timezone, dateFormat: preferences.date_format })
    setSettingsRevision(value => value + 1)
  }, [])

  useEffect(() => {
    if (!supabase) { setSession(false); return }
    supabase.auth.getSession().then(({ data }) => setSession(Boolean(data.session)))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(Boolean(nextSession)))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let active = true
    async function loadRole() {
      if (!supabase || !session) { setIsAdmin(false); return }
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) { setIsAdmin(false); return }
      const { data } = await supabase.from('company_members').select('role').eq('user_id', userData.user.id).eq('is_active', true).maybeSingle()
      if (active) setIsAdmin(data?.role === 'admin')
    }
    void loadRole()
    return () => { active = false }
  }, [session])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    let active = true
    async function loadTheme() {
      if (!supabase || !session) { setTheme('light'); return }
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) return
      const { data: member } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).maybeSingle()
      if (!member) return
      const { data } = await supabase.from('company_settings').select('theme,timezone,date_format').eq('company_id', member.company_id).maybeSingle()
      if (active && data) {
        if (data.theme) setTheme(data.theme as 'light' | 'dark')
        setDatePreferences({ timezone: data.timezone || 'America/Sao_Paulo', dateFormat: data.date_format || 'DD/MM/YYYY' })
      }
    }
    void loadTheme()
    return () => { active = false }
  }, [session])

  useEffect(() => {
    let activeRequest = true
    async function loadStockAlerts() {
      if (!supabase || !session) { setStockAlertLevel('none'); return }
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) { setStockAlertLevel('none'); return }
      const { data: member, error: memberError } = await supabase.from('company_members').select('company_id').eq('user_id', userData.user.id).eq('is_active', true).maybeSingle()
      if (memberError || !member) { setStockAlertLevel('none'); return }
      const companyId = member.company_id as string
      const [productsRes, balancesRes, locationsRes, settingsRes] = await Promise.all([
        supabase.from('products').select('id,minimum_stock').eq('company_id', companyId).eq('is_active', true),
        supabase.from('stock_balances').select('product_id,stock_location_id,quantity_on_hand,expiration_date').eq('company_id', companyId),
        supabase.from('stock_locations').select('id,location_type').eq('company_id', companyId).eq('is_active', true),
        supabase.from('company_settings').select('expiration_alert_days,low_stock_alert_enabled,timezone').eq('company_id', companyId).maybeSingle(),
      ])
      if (!activeRequest) return
      if (productsRes.error || balancesRes.error || locationsRes.error) { setStockAlertLevel('none'); return }
      const locations = new Map((locationsRes.data || []).map(location => [location.id, location.location_type]))
      const ownBalances = (balancesRes.data || []).filter(balance => locations.get(balance.stock_location_id) !== 'partner')
      const dateParts = new Intl.DateTimeFormat('en-US', { timeZone: settingsRes.data?.timezone || 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
      const part = (type: string) => dateParts.find(item => item.type === type)?.value || '01'
      const year = Number(part('year')), month = Number(part('month')), day = Number(part('day'))
      const today = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
      const expirationDate = new Date(Date.UTC(year, month - 1, day + Number(settingsRes.data?.expiration_alert_days || 30)))
      const limitDate = expirationDate.toISOString().slice(0, 10)
      const hasExpired = ownBalances.some(balance => Number(balance.quantity_on_hand) > 0 && balance.expiration_date && balance.expiration_date < today)
      const hasExpiring = ownBalances.some(balance => Number(balance.quantity_on_hand) > 0 && balance.expiration_date && balance.expiration_date >= today && balance.expiration_date <= limitDate)
      const totals = new Map<string, number>()
      ownBalances.forEach(balance => totals.set(balance.product_id, (totals.get(balance.product_id) || 0) + Number(balance.quantity_on_hand || 0)))
      const hasLowStock = settingsRes.data?.low_stock_alert_enabled !== false && (productsRes.data || []).some(product => Number(product.minimum_stock) > 0 && (totals.get(product.id) || 0) <= Number(product.minimum_stock))
      setStockAlertLevel(hasExpired ? 'critical' : hasLowStock || hasExpiring ? 'warning' : 'none')
    }
    void loadStockAlerts()
    const channel = supabase?.channel('stock-menu-alerts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stock_balances' }, () => { void loadStockAlerts() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => { void loadStockAlerts() })
      .subscribe()
    return () => { activeRequest = false; if (channel && supabase) void supabase.removeChannel(channel) }
  }, [session, active, settingsRevision])

  if (session === null) return <div className="loading-screen"><div className="brand-mark">ch</div><span>Preparando seu ambiente...</span></div>
  if (!session) return <Login onLogin={() => setSession(true)} />

  const groups = [...new Set(sections.map(item => item.group))]
  const activeSection = sections.find(item => item.label === active)
  const ActiveIcon = activeSection?.icon ?? LayoutDashboard

  async function logout() {
    await supabase?.auth.signOut()
    setSession(false)
  }

  return (
    <div className="app-shell">
      {mobileOpen && <button className="mobile-scrim" aria-label="Fechar menu" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">ch</div>
          <div><strong>charmell</strong><span>ERP • GESTÃO</span></div>
          <button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><X size={18}/></button>
        </div>
        <div className="company-switch"><div className="company-avatar">C</div><div><strong>Charmell Gastronomia</strong><span>Empresa principal</span></div><ChevronDown size={15}/></div>
        <nav className="side-nav">
          <div className="nav-caption">NAVEGAÇÃO</div>
          {groups.map(group => <div className="nav-group" key={group}><p>{group}</p>{sections.filter(item => item.group === group).map(item => {
            const Icon = item.icon
            return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileOpen(false) }}><Icon size={18}/><span>{item.label}</span>{item.label === 'Estoque' && stockAlertLevel !== 'none' && <i className={'nav-dot ' + stockAlertLevel} title={stockAlertLevel === 'critical' ? 'Há lote(s) vencido(s) no estoque' : 'Há alerta(s) de estoque baixo ou validade próxima'} aria-label={stockAlertLevel === 'critical' ? 'Alerta crítico: lote vencido' : 'Atenção: estoque baixo ou validade próxima'}/>}</button>
          })}</div>)}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Precisa de ajuda?</strong><span>Consulte o guia do sistema.</span><button onClick={() => setActive('Ajuda')}>Acessar suporte <ArrowUpRight size={14}/></button></div><button className="profile-row" onClick={logout}><div className="profile-avatar">A</div><div><strong>Administrador</strong><span>Sair da conta</span></div><LogOut size={17}/></button></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir menu"><Menu size={20}/></button><div className="breadcrumb">Charmell <span>/</span> <strong>{active}</strong></div></div>
          <div className="topbar-actions"><label className="search-box"><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar no sistema..." /></label><button className="date-chip"><CalendarDays size={16}/>{datePreferences.dateFormat === 'YYYY-MM-DD' ? new Intl.DateTimeFormat('en-CA', { timeZone: datePreferences.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) : new Date().toLocaleDateString('pt-BR', { timeZone: datePreferences.timezone })}</button><button className="notification-button" aria-label="Notificações"><span/></button></div>
        </header>

        <div className="page-content">
          {active === 'Estoque' ? <StockModule/> : active === 'Relatórios' ? <ReportsModule/> : active === 'Financeiro' ? <FinanceModule/> : active === 'Vendas' ? <SalesModule/> : active === 'Venda direta' ? <DirectSalesModule/> : active === 'Encomendas' ? <OrdersModule/> : active === 'Produtos' ? <ProductsModule/> : active === 'Fornecedores' ? <SuppliersModule/> : active === 'Parceiros' ? <PartnersModule/> : active === 'Compras' ? <PurchasesModule/> : active === 'Fichas técnicas' ? <RecipesModule/> : active === 'Produção' ? <ProductionModule/> : active === 'Consignação' ? <ConsignmentModule/> : active === 'Visão geral' ? <DashboardModule onNavigate={setActive}/> : active === 'Configurações' ? <SettingsModule isAdmin={isAdmin} onPreferencesChange={handlePreferencesChange}/> : <section className="module-placeholder"><div className="module-icon"><ActiveIcon size={25}/></div><p className="eyebrow">MÓDULO DO CHARMELL ERP</p><h1>{active}</h1><p>Esta área será desenvolvida e testada na sua etapa correspondente. Nenhuma operação fictícia está habilitada.</p><button className="primary-button" onClick={() => setActive('Visão geral')}>Voltar ao painel</button></section>}
          <footer className="app-footer"><span>© {new Date().getFullYear()} Charmell Gastronomia</span><span>Charmell ERP <b>•</b> Versão inicial 0.1.0</span></footer>
        </div>
      </main>
    </div>
  )
}

function SettingsModule({ isAdmin, onPreferencesChange }: { isAdmin: boolean; onPreferencesChange: (preferences: { theme: 'light' | 'dark'; timezone: string; date_format: string }) => void }) {
  const [showReset, setShowReset] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  async function resetData(event: FormEvent) {
    event.preventDefault()
    if (!supabase || confirmation !== 'REINICIAR') return
    setBusy(true)
    setFeedback(null)
    const { error } = await supabase.rpc('reset_company_data', { p_confirmation: confirmation })
    setBusy(false)
    if (error) { setFeedback({ type: 'error', message: error.message || 'Não foi possível reiniciar os dados.' }); return }
    setShowReset(false)
    setConfirmation('')
    setFeedback({ type: 'success', message: 'Os dados operacionais e cadastros foram reiniciados. A empresa, o administrador e as configurações essenciais foram preservados.' })
  }

  return <>
    <div className="welcome-row"><div><p className="eyebrow">SISTEMA • ADMINISTRAÇÃO</p><h1>Configurações</h1><p className="muted">Gerencie as preferências e a manutenção do ambiente.</p></div></div>
    <CompanySettings />
    <UserAccessSettings isAdmin={isAdmin} />
    <SystemPreferencesSettings isAdmin={isAdmin} onPreferencesChange={onPreferencesChange} />
    <BackupRestoreSettings isAdmin={isAdmin} />
    <section className="settings-card">
      <div className="settings-card-head"><div className="settings-icon"><ShieldCheck size={20}/></div><div><h2>Segurança e manutenção</h2><p>Ferramentas administrativas da Charmell Gastronomia.</p></div></div>
      <div className="settings-divider"/>
      <div className="reset-row"><div className="reset-copy"><span className="danger-eyebrow">AÇÃO DE MANUTENÇÃO</span><h3>Reiniciar / Começar do zero</h3><p>Apaga os dados operacionais e os cadastros de teste para iniciar uma nova rodada de testes ou preparar o primeiro uso.</p></div><button className="danger-button" disabled={!isAdmin} onClick={() => { setFeedback(null); setShowReset(true) }}><RefreshCw size={15}/> Reiniciar dados</button></div>
      <div className="preserve-note"><ShieldCheck size={17}/><div><strong>O que será preservado</strong><p>Empresa, usuário e acesso do administrador, unidades de medida, categorias, locais de estoque e configurações essenciais.</p></div></div>
      <div className="delete-note"><ShieldAlert size={17}/><div><strong>O que será apagado</strong><p>Compras, ordens de produção, fichas técnicas, remessas e acertos de consignação, movimentações, lotes e inventários de estoque, produtos, fornecedores, parceiros e demais cadastros operacionais.</p></div></div>
      {!isAdmin && <p className="permission-note">Somente o usuário administrador pode executar esta ação.</p>}
      {feedback && <div className={'reset-feedback ' + feedback.type}>{feedback.message}</div>}
    </section>
    {showReset && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !busy) setShowReset(false) }}><section className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="reset-title"><div className="modal-warning-icon"><AlertTriangle size={22}/></div><button className="modal-close" aria-label="Fechar" disabled={busy} onClick={() => setShowReset(false)}><X size={18}/></button><p className="danger-eyebrow">AÇÃO IRREVERSÍVEL</p><h2 id="reset-title">Reiniciar os dados da empresa?</h2><p className="modal-description">Todos os registros operacionais e cadastros listados nesta tela serão apagados. Esta ação não pode ser desfeita.</p><div className="modal-preserve"><strong>Continuarão intactos:</strong><span>Empresa, administrador, acesso, unidades, categorias e locais de estoque.</span></div><form onSubmit={resetData}><label className="confirm-label">Para confirmar, digite <strong>REINICIAR</strong><input autoFocus value={confirmation} onChange={e => setConfirmation(e.target.value.toUpperCase())} placeholder="Digite REINICIAR" /></label><div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => setShowReset(false)}>Cancelar</button><button type="submit" className="danger-button" disabled={busy || confirmation !== 'REINICIAR'}>{busy ? 'Reiniciando...' : 'Confirmar reinicialização'}</button></div></form></section></div>}
  </>
}
export default App