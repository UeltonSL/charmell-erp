import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, CheckCircle2, Save } from 'lucide-react'
import { supabase } from '../lib/supabase'

type CompanyForm = {
  legal_name: string
  trade_name: string
  tax_id: string
  email: string
  phone: string
  postal_code: string
  address: string
  address_number: string
  address_complement: string
  neighborhood: string
  city: string
  state: string
}

const emptyForm: CompanyForm = {
  legal_name: '', trade_name: '', tax_id: '', email: '', phone: '',
  postal_code: '', address: '', address_number: '', address_complement: '',
  neighborhood: '', city: '', state: '',
}

export default function CompanySettings() {
  const [companyId, setCompanyId] = useState('')
  const [canEdit, setCanEdit] = useState(false)
  const [form, setForm] = useState<CompanyForm>(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function loadCompany() {
      if (!supabase) { if (active) { setError('A conexão com o banco de dados não está configurada.'); setLoading(false) } return }
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError || !userData.user) { if (active) { setError('Não foi possível identificar o usuário conectado.'); setLoading(false) } return }
      const { data: membership, error: membershipError } = await supabase
        .from('company_members')
        .select('company_id,role')
        .eq('user_id', userData.user.id)
        .eq('is_active', true)
        .single()
      if (membershipError || !membership) { if (active) { setError('Não encontramos uma empresa ativa vinculada a este acesso.'); setLoading(false) } return }
      const { data, error: companyError } = await supabase
        .from('companies')
        .select('id,legal_name,trade_name,tax_id,email,phone,postal_code,address,address_number,address_complement,neighborhood,city,state')
        .eq('id', membership.company_id)
        .single()
      if (!active) return
      setCanEdit(membership.role === 'admin')
      if (companyError || !data) setError(companyError?.message || 'Não foi possível carregar os dados da empresa.')
      else {
        setCompanyId(data.id)
        setForm({
          legal_name: data.legal_name || '', trade_name: data.trade_name || '',
          tax_id: data.tax_id || '', email: data.email || '', phone: data.phone || '',
          postal_code: data.postal_code || '', address: data.address || '',
          address_number: data.address_number || '', address_complement: data.address_complement || '',
          neighborhood: data.neighborhood || '', city: data.city || '', state: (data.state || '').trim(),
        })
      }
      setLoading(false)
    }
    void loadCompany()
    return () => { active = false }
  }, [])

  function updateField(field: keyof CompanyForm, value: string) {
    setForm(current => ({ ...current, [field]: value }))
    setNotice('')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!supabase || !companyId || !canEdit || !form.legal_name.trim()) return
    setSaving(true)
    setError('')
    setNotice('')
    const { data, error: saveError } = await supabase
      .from('companies')
      .update({
        ...form,
        legal_name: form.legal_name.trim(),
        trade_name: form.trade_name.trim() || null,
        tax_id: form.tax_id.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        postal_code: form.postal_code.trim() || null,
        address: form.address.trim() || null,
        address_number: form.address_number.trim() || null,
        address_complement: form.address_complement.trim() || null,
        neighborhood: form.neighborhood.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim().toUpperCase() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', companyId)
      .select('id')
      .single()
    setSaving(false)
    if (saveError || !data) setError(saveError?.message || 'Nenhum registro foi atualizado. Verifique sua permissão de administrador.')
    else setNotice('Dados da empresa atualizados com sucesso.')
  }

  return (
    <section className="settings-card company-settings-card">
      <div className="settings-card-head">
        <div className="settings-icon"><Building2 size={20}/></div>
        <div><h2>Dados da empresa</h2><p>Informações cadastrais e de contato da Charmell Gastronomia.</p></div>
      </div>
      {loading ? <p className="settings-loading">Carregando dados da empresa...</p> : (
        <>
          {!canEdit && !error && <p className="permission-note">Acesso somente para consulta. Apenas o administrador pode alterar os dados da empresa.</p>}
          <form className="catalog-form-grid company-settings-form" onSubmit={save}>
            <fieldset disabled={!canEdit || saving}>
              <label>Razão social *
                <input required value={form.legal_name} onChange={e => updateField('legal_name', e.target.value)} />
              </label>
              <label>Nome fantasia
                <input value={form.trade_name} onChange={e => updateField('trade_name', e.target.value)} />
              </label>
              <label>CNPJ / CPF
                <input value={form.tax_id} onChange={e => updateField('tax_id', e.target.value)} placeholder="Documento da empresa" />
              </label>
              <label>E-mail
                <input type="email" value={form.email} onChange={e => updateField('email', e.target.value)} />
              </label>
              <label>Telefone
                <input value={form.phone} onChange={e => updateField('phone', e.target.value)} />
              </label>
              <label>CEP
                <input value={form.postal_code} onChange={e => updateField('postal_code', e.target.value)} />
              </label>
              <label className="span-2">Endereço
                <input value={form.address} onChange={e => updateField('address', e.target.value)} />
              </label>
              <label>Número
                <input value={form.address_number} onChange={e => updateField('address_number', e.target.value)} />
              </label>
              <label>Complemento
                <input value={form.address_complement} onChange={e => updateField('address_complement', e.target.value)} />
              </label>
              <label>Bairro
                <input value={form.neighborhood} onChange={e => updateField('neighborhood', e.target.value)} />
              </label>
              <label>Cidade
                <input value={form.city} onChange={e => updateField('city', e.target.value)} />
              </label>
              <label>UF
                <input maxLength={2} value={form.state} onChange={e => updateField('state', e.target.value)} placeholder="GO" />
              </label>
            </fieldset>
            {error && <div className="catalog-error span-2">{error}</div>}
            {notice && <div className="catalog-notice span-2"><CheckCircle2 size={16}/>{notice}</div>}
            <div className="catalog-form-footer span-2">
              <button className="primary-button" type="submit" disabled={saving || !companyId || !canEdit}>{saving ? 'Salvando...' : <><Save size={15}/> Salvar dados da empresa</>}</button>
            </div>
          </form>
        </>
      )}
    </section>
  )
}
