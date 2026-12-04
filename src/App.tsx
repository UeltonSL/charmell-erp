import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, CalendarDays,
  CheckCircle2, ChevronDown, CircleHelp, ClipboardList, DollarSign,
  Factory, FileText, LayoutDashboard, LogOut, Menu, Package, PackagePlus,
  Search, Settings, ShoppingBag, ShoppingCart, Sparkles, Store, Truck,
  Wallet, X, RefreshCw, ShieldAlert, ShieldCheck,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import CatalogModule from './modules/CatalogModule'
import PurchasesModule from './modules/PurchasesModule'
import RecipesModule from './modules/RecipesModule'
import ProductionModule from './modules/ProductionModule'
import ConsignmentModule from './modules/ConsignmentModule'
import SalesModule from './modules/SalesModule'
import FinanceModule from './modules/FinanceModule'
import ReportsModule from './modules/ReportsModule'
import StockModule from './modules/StockModule'

type Section = { label: string; icon: LucideIcon; group: string }
const sections: Section[] = [
  { label: 'Visão geral', icon: LayoutDashboard, group: 'Principal' },
  { label: 'Vendas e caixa', icon: ShoppingBag, group: 'Operação' },
  { label: 'Estoque', icon: Boxes, group: 'Operação' },
  { label: 'Produtos', icon: Package, group: 'Cadastros' },
  { label: 'Compras', icon: ShoppingCart, group: 'Cadastros' },
  { label: 'Fichas técnicas', icon: ClipboardList, group: 'Produção' },
  { label: 'Produção', icon: Factory, group: 'Produção' },
  { label: 'Consignação', icon: Store, group: 'Comercial' },
  { label: 'Financeiro', icon: Wallet, group: 'Gestão' },
  { label: 'Relatórios', icon: FileText, group: 'Gestão' },
  { label: 'Configurações', icon: Settings, group: 'Sistema' },
]

const currency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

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
          {groups.map(group => <div className="nav-group" key={group}><p>{group}</p>{sections.filter(item => item.group === group).map(item => {
            const Icon = item.icon
            return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileOpen(false) }}><Icon size={18}/><span>{item.label}</span>{item.label === 'Estoque' && <i className="nav-dot"/>}</button>
          })}</div>)}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Precisa de ajuda?</strong><span>Consulte o guia do sistema.</span><button onClick={() => setActive('Ajuda')}>Acessar suporte <ArrowUpRight size={14}/></button></div><button className="profile-row" onClick={logout}><div className="profile-avatar">A</div><div><strong>Administrador</strong><span>Sair da conta</span></div><LogOut size={17}/></button></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir menu"><Menu size={20}/></button><div className="breadcrumb">Charmell <span>/</span> <strong>{active}</strong></div></div>
          <div className="topbar-actions"><label className="search-box"><Search size={17}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar no sistema..." /></label><button className="date-chip"><CalendarDays size={16}/>{new Date().toLocaleDateString('pt-BR')}</button><button className="notification-button" aria-label="Notificações"><span/></button></div>
        </header>

        <div className="page-content">
          {active === 'Estoque' ? <StockModule/> : active === 'Relatórios' ? <ReportsModule/> : active === 'Financeiro' ? <FinanceModule/> : active === 'Vendas e caixa' ? <SalesModule/> : active === 'Produtos' ? <CatalogModule/> : active === 'Compras' ? <PurchasesModule/> : active === 'Fichas técnicas' ? <RecipesModule/> : active === 'Produção' ? <ProductionModule/> : active === 'Consignação' ? <ConsignmentModule/> : active === 'Visão geral' ? <>
            <div className="welcome-row"><div><p className="eyebrow">QUINTA-FEIRA • GESTÃO DO NEGÓCIO</p><h1>Visão geral</h1><p className="muted">Acompanhe os principais indicadores da sua operação.</p></div><div className="welcome-tag"><Sparkles size={16}/> Seu negócio, em um só lugar</div></div>
            <div className="setup-banner"><div className="setup-banner-icon"><CheckCircle2 size={19}/></div><div><strong>Seu ambiente está pronto para ser configurado</strong><p>O painel está conectado à estrutura inicial. Os indicadores serão preenchidos quando os módulos operacionais estiverem ativos.</p></div><button onClick={() => setActive('Configurações')}>Configurar ambiente <ArrowUpRight size={15}/></button></div>
            <div className="section-heading"><div><h2>Resumo do negócio</h2><p>Indicadores do período atual</p></div><span className="period-label">Dados ainda não disponíveis</span></div>
            <div className="metrics-grid">
              <Metric icon={DollarSign} label="Faturamento" value={currency(0)} note="Aguardando vendas" tone="green"/>
              <Metric icon={ShoppingBag} label="Vendas realizadas" value="—" note="Módulo em preparação" tone="blue"/>
              <Metric icon={ArrowDownRight} label="Despesas" value={currency(0)} note="Aguardando lançamentos" tone="orange"/>
              <Metric icon={Wallet} label="Resultado" value="—" note="Calculado após integração" tone="purple"/>
            </div>
            <div className="dashboard-grid">
              <section className="panel sales-panel"><div className="panel-heading"><div><h3>Visão financeira</h3><p>Entradas e saídas ao longo do tempo</p></div><span className="panel-chip">Sem movimentações</span></div><div className="empty-chart"><div className="chart-placeholder"><Activity size={27}/><strong>Seu gráfico aparecerá aqui</strong><span>Assim que houver vendas e lançamentos financeiros.</span></div><div className="chart-lines"><i/><i/><i/><i/></div></div></section>
              <section className="panel quick-panel"><div className="panel-heading"><div><h3>Acesso rápido</h3><p>Atalhos para tarefas frequentes</p></div></div><div className="quick-links"><Quick icon={PackagePlus} label="Cadastrar produto" onClick={() => setActive('Produtos')}/><Quick icon={Truck} label="Registrar compra" onClick={() => setActive('Compras')}/><Quick icon={Factory} label="Nova produção" onClick={() => setActive('Produção')}/><Quick icon={Store} label="Enviar consignação" onClick={() => setActive('Consignação')}/></div></section>
            </div>
            <div className="bottom-grid"><section className="panel"><div className="panel-heading"><div><h3>Estoque em atenção</h3><p>Produtos com estoque baixo ou próximo do vencimento</p></div><button className="text-action" onClick={() => setActive('Estoque')}>Ver estoque <ArrowUpRight size={14}/></button></div><div className="empty-state"><Boxes size={22}/><span>Nenhum registro para exibir ainda.</span></div></section><section className="panel"><div className="panel-heading"><div><h3>Atividade recente</h3><p>Últimas movimentações do sistema</p></div><button className="text-action" onClick={() => setActive('Relatórios')}>Ver histórico <ArrowUpRight size={14}/></button></div><div className="empty-state"><Activity size={22}/><span>As movimentações aparecerão aqui.</span></div></section></div>
          </> : active === 'Configurações' ? <SettingsModule isAdmin={isAdmin}/> : <section className="module-placeholder"><div className="module-icon"><ActiveIcon size={25}/></div><p className="eyebrow">MÓDULO DO CHARMELL ERP</p><h1>{active}</h1><p>Esta área será desenvolvida e testada na sua etapa correspondente. Nenhuma operação fictícia está habilitada.</p><button className="primary-button" onClick={() => setActive('Visão geral')}>Voltar ao painel</button></section>}
          <footer className="app-footer"><span>© {new Date().getFullYear()} Charmell Gastronomia</span><span>Charmell ERP <b>•</b> Versão inicial 0.1.0</span></footer>
        </div>
      </main>
    </div>
  )
}

function SettingsModule({ isAdmin }: { isAdmin: boolean }) {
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
function Metric({ icon: Icon, label, value, note, tone }: { icon: LucideIcon; label: string; value: string; note: string; tone: string }) {
  return <section className="metric-card"><div className="metric-top"><span>{label}</span><div className={`metric-icon ${tone}`}><Icon size={18}/></div></div><strong>{value}</strong><small>{note}</small></section>
}
function Quick({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return <button className="quick-link" onClick={onClick}><span><Icon size={17}/></span>{label}<ArrowUpRight size={14}/></button>
}
export default App