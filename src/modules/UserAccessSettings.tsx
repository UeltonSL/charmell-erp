import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ShieldCheck, Users, RefreshCw, CheckCircle2, UserPlus, Mail, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Member = {
  id: string
  user_id: string
  role: 'admin' | 'manager' | 'operator' | 'viewer'
  is_active: boolean
  created_at: string
}

type Role = 'manager' | 'operator' | 'viewer'

const roleLabels: Record<Member['role'], string> = {
  admin: 'Administrador',
  manager: 'Gerente',
  operator: 'Operador',
  viewer: 'Consulta',
}

export default function UserAccessSettings({ isAdmin }: { isAdmin: boolean }) {
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<Role>('operator')
  const [sendingInvite, setSendingInvite] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadMembers = useCallback(async () => {
    if (!supabase || !isAdmin) { setLoading(false); return }
    setLoading(true)
    setError('')
    const { data, error: queryError } = await supabase
      .from('company_members')
      .select('id,user_id,role,is_active,created_at')
      .order('created_at', { ascending: true })
    if (queryError) setError(queryError.message || 'Não foi possível carregar os acessos.')
    else setMembers((data || []) as Member[])
    setLoading(false)
  }, [isAdmin])

  useEffect(() => { void loadMembers() }, [loadMembers])

  async function sendInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !isAdmin || !inviteEmail.trim()) return
    setSendingInvite(true)
    setError('')
    setNotice('')
    const { data, error: inviteError } = await supabase.functions.invoke('invite-company-user', {
      body: { email: inviteEmail.trim().toLowerCase(), role: inviteRole },
    })
    setSendingInvite(false)
    if (inviteError || data?.error) {
      setError(data?.error || inviteError?.message || 'Não foi possível enviar o convite.')
      return
    }
    setInviteEmail('')
    setInviteRole('operator')
    setNotice(`Convite enviado para ${data.email}. O usuário poderá definir a própria senha pelo link recebido.`)
    await loadMembers()
  }

  async function removeMember(member: Member) {
    if (!supabase || !isAdmin || member.role === 'admin') return
    const confirmed = window.confirm('Remover este usuário da Charmell? Se for um convite pendente, ele será cancelado. Se a conta não tiver outros vínculos, também será excluída do Auth.')
    if (!confirmed) return
    setBusyId(member.id)
    setError('')
    setNotice('')
    const { data, error: removeError } = await supabase.functions.invoke('remove-company-user', {
      body: { memberId: member.id },
    })
    setBusyId('')
    if (removeError || data?.error || !data?.ok) {
      setError(data?.error || removeError?.message || 'Não foi possível remover o usuário.')
      return
    }
    setMembers(current => current.filter(item => item.id !== member.id))
    setNotice(data.warning || data.message || 'Acesso removido da empresa.')
  }

  async function updateMember(member: Member, changes: Partial<Pick<Member, 'role' | 'is_active'>>) {
    if (!supabase || !isAdmin || member.role === 'admin') return
    setBusyId(member.id)
    setError('')
    setNotice('')
    const { data, error: updateError } = await supabase
      .from('company_members')
      .update(changes)
      .eq('id', member.id)
      .select('id')
      .single()
    setBusyId('')
    if (updateError || !data) {
      setError(updateError?.message || 'Nenhuma alteração foi aplicada. Confira sua permissão.')
      return
    }
    setMembers(current => current.map(item => item.id === member.id ? { ...item, ...changes } : item))
    setNotice('Permissões do usuário atualizadas.')
  }

  return (
    <section className="settings-card user-access-card">
      <div className="settings-card-head">
        <div className="settings-icon"><Users size={20}/></div>
        <div><h2>Usuários e permissões</h2><p>Convide pessoas para acessar o sistema e gerencie os vínculos da empresa.</p></div>
        <button type="button" className="secondary-button user-refresh" onClick={() => void loadMembers()} disabled={loading}><RefreshCw size={14}/> Atualizar</button>
      </div>
      {!isAdmin ? <p className="permission-note">Somente o administrador pode consultar e gerenciar os acessos da empresa.</p> : (
        <>
          <form className="user-invite-form" onSubmit={sendInvite}>
            <div className="user-invite-heading"><UserPlus size={17}/><strong>Adicionar novo usuário</strong></div>
            <p>Informe o e-mail da pessoa. Ela receberá um convite para criar a senha e acessar a Charmell.</p>
            <div className="user-invite-fields">
              <label>E-mail do novo usuário
                <input type="email" required value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} placeholder="nome@exemplo.com" autoComplete="off"/>
              </label>
              <label>Função inicial
                <select value={inviteRole} onChange={event => setInviteRole(event.target.value as Role)}>
                  <option value="manager">Gerente</option>
                  <option value="operator">Operador</option>
                  <option value="viewer">Consulta</option>
                </select>
              </label>
              <button type="submit" className="primary-button" disabled={sendingInvite || !inviteEmail.trim()}><Mail size={15}/>{sendingInvite ? 'Enviando convite...' : 'Enviar convite'}</button>
            </div>
            <small>Por segurança, novos convites não podem conceder a função Administrador.</small>
          </form>
          <div className="user-access-intro"><ShieldCheck size={17}/><p>Os administradores têm controle total. Para proteger o acesso principal, contas com função Administrador não podem ser alteradas ou desativadas nesta tela.</p></div>
          {loading ? <p className="settings-loading">Carregando usuários...</p> : members.length === 0 ? <p className="settings-loading">Nenhum usuário vinculado encontrado.</p> : (
            <div className="user-access-list">
              {members.map(member => (
                <div className="user-access-row" key={member.id}>
                  <div className="user-access-identity">
                    <strong>{roleLabels[member.role]}</strong>
                    <span title={member.user_id}>ID: {member.user_id.slice(0, 8)}…{member.user_id.slice(-4)}</span>
                    <small>Vinculado em {new Date(member.created_at).toLocaleDateString('pt-BR')}</small>
                  </div>
                  <div className="user-access-controls">
                    {member.role === 'admin' ? <span className="user-admin-lock"><ShieldCheck size={14}/> Administrador protegido</span> : (
                      <>
                        <label>Função
                          <select value={member.role} disabled={busyId === member.id} onChange={event => void updateMember(member, { role: event.target.value as Member['role'] })}>
                            <option value="manager">Gerente</option>
                            <option value="operator">Operador</option>
                            <option value="viewer">Consulta</option>
                          </select>
                        </label>
                        <button type="button" className={member.is_active ? 'user-status-active' : 'user-status-inactive'} disabled={busyId === member.id} onClick={() => void updateMember(member, { is_active: !member.is_active })}>
                          {busyId === member.id ? 'Salvando…' : member.is_active ? 'Acesso ativo' : 'Acesso inativo'}
                        </button>
                        <button type="button" className="user-remove-button" disabled={busyId === member.id} onClick={() => void removeMember(member)} title="Remover acesso ou cancelar convite">
                          <Trash2 size={14}/>{busyId === member.id ? 'Removendo…' : 'Remover'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && <div className="catalog-error">{error}</div>}
          {notice && <div className="catalog-notice"><CheckCircle2 size={16}/>{notice}</div>}
          <p className="user-access-footnote">A lista apresenta o identificador da conta. Convites são enviados para e-mails que ainda não possuem cadastro no Auth deste projeto. A matriz de permissões por módulo será uma etapa posterior.</p>
        </>
      )}
    </section>
  )
}
