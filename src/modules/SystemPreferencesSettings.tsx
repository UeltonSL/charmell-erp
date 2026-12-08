import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarClock, Globe2, Moon, Palette, Save, Sun } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Theme = 'light' | 'dark'
type Preferences = {
  language: string
  currency: string
  timezone: string
  date_format: string
  number_format: string
  expiration_alert_days: number
  low_stock_alert_enabled: boolean
  theme: Theme
}

const defaults: Preferences = {
  language: 'pt-BR',
  currency: 'BRL',
  timezone: 'America/Sao_Paulo',
  date_format: 'DD/MM/YYYY',
  number_format: 'pt-BR',
  expiration_alert_days: 30,
  low_stock_alert_enabled: true,
  theme: 'light',
}

type Props = { isAdmin: boolean; onPreferencesChange: (preferences: Pick<Preferences, 'theme' | 'timezone' | 'date_format'>) => void }

export default function SystemPreferencesSettings({ isAdmin, onPreferencesChange }: Props) {
  const [companyId, setCompanyId] = useState('')
  const [userId, setUserId] = useState('')
  const [values, setValues] = useState<Preferences>(defaults)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setFeedback({ type: 'error', message: 'Conexão com o banco não configurada.' }); setLoading(false); return }
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData.user) {
        if (active) { setFeedback({ type: 'error', message: 'Não foi possível identificar o usuário autenticado.' }); setLoading(false) }
        return
      }
      const { data: membership, error: membershipError } = await supabase
        .from('company_members').select('company_id').eq('user_id', authData.user.id).eq('is_active', true).maybeSingle()
      if (membershipError || !membership) {
        if (active) { setFeedback({ type: 'error', message: membershipError?.message || 'Nenhuma empresa ativa foi encontrada para este usuário.' }); setLoading(false) }
        return
      }
      const { data, error } = await supabase.from('company_settings').select('language,currency,timezone,date_format,number_format,expiration_alert_days,low_stock_alert_enabled,theme').eq('company_id', membership.company_id).maybeSingle()
      if (!active) return
      if (error) setFeedback({ type: 'error', message: error.message || 'Não foi possível carregar as preferências.' })
      else if (data) {
        setValues({ ...defaults, ...data })
        onPreferencesChange({ theme: data.theme as Theme, timezone: data.timezone, date_format: data.date_format })
      }
      setCompanyId(membership.company_id)
      setUserId(authData.user.id)
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [onPreferencesChange])

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setValues(current => ({ ...current, [key]: value }))
    setFeedback(null)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !companyId || !userId || !isAdmin) return
    setSaving(true)
    setFeedback(null)
    const { data, error } = await supabase.from('company_settings').upsert({
      company_id: companyId,
      ...values,
      updated_by: userId,
    }, { onConflict: 'company_id' }).select('company_id,theme').single()
    setSaving(false)
    if (error || !data) {
      setFeedback({ type: 'error', message: error?.message || 'O banco não confirmou a gravação das preferências.' })
      return
    }
    onPreferencesChange({ theme: data.theme as Theme, timezone: values.timezone, date_format: values.date_format })
    setFeedback({ type: 'success', message: 'Preferências salvas com sucesso.' })
  }

  return (
    <section className="settings-card system-preferences-card">
      <div className="settings-card-head">
        <div className="settings-icon"><Palette size={20}/></div>
        <div><h2>Preferências do sistema</h2><p>Idioma, padrões regionais, alertas operacionais e aparência.</p></div>
      </div>
      <div className="settings-divider"/>
      {loading ? <p className="preferences-loading">Carregando preferências da empresa...</p> : (
        <form className="preferences-form" onSubmit={save}>
          <div className="preferences-section-title"><Globe2 size={16}/><strong>Regional e formatos</strong></div>
          <div className="preferences-grid">
            <label>Idioma
              <select value={values.language} disabled>
                <option value="pt-BR">Português (Brasil)</option>
              </select>
              <small>Outros idiomas serão habilitados quando houver tradução completa da aplicação.</small>
            </label>
            <label>Moeda operacional
              <select value={values.currency} disabled>
                <option value="BRL">Real brasileiro (R$)</option>
              </select>
              <small>A moeda permanece em BRL para manter os valores atuais consistentes.</small>
            </label>
            <label>Fuso horário
              <select value={values.timezone} disabled={!isAdmin} onChange={e => update('timezone', e.target.value)}>
                <option value="America/Sao_Paulo">Brasília (UTC−03:00)</option>
                <option value="America/Manaus">Manaus (UTC−04:00)</option>
                <option value="America/Rio_Branco">Rio Branco (UTC−05:00)</option>
                <option value="America/Noronha">Fernando de Noronha (UTC−02:00)</option>
              </select>
            </label>
            <label>Formato de data
              <select value={values.date_format} disabled={!isAdmin} onChange={e => update('date_format', e.target.value)}>
                <option value="DD/MM/YYYY">DD/MM/AAAA</option>
                <option value="YYYY-MM-DD">AAAA-MM-DD</option>
              </select>
            </label>
            <label>Formato de números
              <select value={values.number_format} disabled={!isAdmin} onChange={e => update('number_format', e.target.value)}>
                <option value="pt-BR">1.234,56</option>
                <option value="en-US">1,234.56</option>
              </select>
            </label>
          </div>

          <div className="preferences-section-title"><CalendarClock size={16}/><strong>Alertas operacionais</strong></div>
          <div className="preferences-grid">
            <label>Alertar sobre vencimento com antecedência de
              <select value={values.expiration_alert_days} disabled={!isAdmin} onChange={e => update('expiration_alert_days', Number(e.target.value))}>
                {[7, 15, 30, 45, 60].map(days => <option key={days} value={days}>{days} dias</option>)}
              </select>
            </label>
            <label className="preferences-toggle-label">Alerta de estoque mínimo
              <span className="preferences-toggle"><input type="checkbox" checked={values.low_stock_alert_enabled} disabled={!isAdmin} onChange={e => update('low_stock_alert_enabled', e.target.checked)}/><span>Exibir alerta quando o saldo atingir ou ficar abaixo do mínimo</span></span>
            </label>
          </div>

          <div className="preferences-section-title"><Palette size={16}/><strong>Aparência</strong></div>
          <div className="theme-options">
            <button type="button" className={values.theme === 'light' ? 'theme-option selected' : 'theme-option'} disabled={!isAdmin} onClick={() => update('theme', 'light')}><Sun size={19}/><span><strong>Tema claro</strong><small>Visual tradicional e iluminado</small></span><i/></button>
            <button type="button" className={values.theme === 'dark' ? 'theme-option selected' : 'theme-option'} disabled={!isAdmin} onClick={() => update('theme', 'dark')}><Moon size={19}/><span><strong>Tema escuro</strong><small>Visual com fundos escuros</small></span><i/></button>
          </div>
          {!isAdmin && <p className="permission-note">Somente o Administrador pode alterar as preferências da empresa.</p>}
          {feedback && <div className={'reset-feedback ' + feedback.type}>{feedback.message}</div>}
          {isAdmin && <div className="preferences-footer"><button type="submit" className="primary-button" disabled={saving || !companyId}><Save size={15}/>{saving ? 'Salvando...' : 'Salvar preferências'}</button></div>}
        </form>
      )}
    </section>
  )
}
