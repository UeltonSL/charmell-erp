import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, Users, RefreshCw, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Member = {
  id: string
  user_id: string
  role: 'admin' | 'manager' | 'operator' | 'viewer'
  is_active: boolean
  created_at: string
}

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
        <div><h2>Usuários e permissões</h2><p>Gerencie os acessos já vinculados à empresa e seus níveis de atuação.</p></div>
        <button type="button" className="secondary-button user-refresh" onClick={() => void loadMembers()} disabled={loading}><RefreshCw size={14}/> Atualizar</button>
      </div>
      {!isAdmin ? <p className="permission-note">Somente o administrador pode consultar e gerenciar os acessos da empresa.</p> : loading ? <p className="settings-loading">Carregando usuários...</p> : (
        <>
          <div className="user-access-intro"><ShieldCheck size={17}/><p>Os administradores têm controle total. Para proteger o acesso principal, contas com função Administrador não podem ser alteradas ou desativadas nesta tela.</p></div>
          {members.length === 0 ? <p className="settings-loading">Nenhum usuário vinculado encontrado.</p> : (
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
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && <div className="catalog-error">{error}</div>}
          {notice && <div className="catalog-notice"><CheckCircle2 size={16}/>{notice}</div>}
          <p className="user-access-footnote">Esta etapa gerencia os vínculos existentes. Convites por e-mail e permissões individuais por módulo serão habilitados após a configuração segura do serviço administrativo de autenticação.</p>
        </>
      )}
    </section>
  )
}
