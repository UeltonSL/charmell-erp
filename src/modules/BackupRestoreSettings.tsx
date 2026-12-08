import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AlertTriangle, CheckCircle2, Download, FileCheck2, FileUp, HardDriveDownload, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './BackupRestoreSettings.css'

const BACKUP_TABLES = [
  'categories', 'measure_units', 'suppliers', 'partners', 'products', 'stock_locations',
  'company_settings', 'purchase_orders', 'purchase_items', 'recipes', 'recipe_items',
  'production_orders', 'production_items', 'stock_lots', 'stock_movements',
  'stock_inventory_counts', 'stock_inventory_count_items', 'consignment_remittances',
  'consignment_remittance_items', 'consignment_settlements', 'consignment_settlement_items',
  'cash_register_sessions', 'sales', 'sale_items', 'sale_payments', 'sale_stock_allocations',
  'cash_register_movements', 'financial_entries', 'financial_payments',
] as const

const MAX_FILE_SIZE = 20 * 1024 * 1024
const BACKUP_FORMAT = 'charmell-erp-backup'
const BACKUP_VERSION = 1

type BackupData = Record<string, Record<string, unknown>[]>
type BackupFile = {
  format: string
  version: number
  created_at: string
  company_id: string
  company_name: string
  checksum_sha256: string
  data: BackupData
}
type Feedback = { type: 'success' | 'error'; message: string }

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('')
}

function countRecords(data: BackupData) {
  return Object.values(data).reduce((total, rows) => total + rows.length, 0)
}

export default function BackupRestoreSettings({ isAdmin }: { isAdmin: boolean }) {
  const [companyId, setCompanyId] = useState('')
  const [companyName, setCompanyName] = useState('Charmell Gastronomia')
  const [loadingCompany, setLoadingCompany] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [backup, setBackup] = useState<BackupFile | null>(null)
  const [fileName, setFileName] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    async function loadCompany() {
      if (!supabase || !isAdmin) { setLoadingCompany(false); return }
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData.user) {
        if (active) { setFeedback({ type: 'error', message: 'Não foi possível identificar a sessão autenticada.' }); setLoadingCompany(false) }
        return
      }
      const { data: member, error: memberError } = await supabase
        .from('company_members').select('company_id').eq('user_id', authData.user.id).eq('is_active', true).maybeSingle()
      if (memberError || !member) {
        if (active) { setFeedback({ type: 'error', message: memberError?.message || 'Empresa ativa não encontrada.' }); setLoadingCompany(false) }
        return
      }
      const { data: company } = await supabase.from('companies').select('legal_name,trade_name').eq('id', member.company_id).maybeSingle()
      if (active) {
        setCompanyId(member.company_id)
        setCompanyName(company?.trade_name || company?.legal_name || 'Charmell Gastronomia')
        setLoadingCompany(false)
      }
    }
    void loadCompany()
    return () => { active = false }
  }, [isAdmin])

  async function exportBackup() {
    if (!supabase || !companyId || !isAdmin) return
    setExporting(true)
    setFeedback(null)
    try {
      const data: BackupData = {}
      for (const table of BACKUP_TABLES) {
        const rows: Record<string, unknown>[] = []
        const pageSize = 500
        let offset = 0
        while (true) {
          const { data: page, error } = await supabase.from(table).select('*').eq('company_id', companyId).range(offset, offset + pageSize - 1)
          if (error) throw new Error(`Falha ao exportar ${table}: ${error.message}`)
          const batch = (page || []) as Record<string, unknown>[]
          rows.push(...batch)
          if (batch.length < pageSize) break
          offset += pageSize
        }
        data[table] = rows
      }

      const checksum = await sha256(JSON.stringify(data))
      const file: BackupFile = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        created_at: new Date().toISOString(),
        company_id: companyId,
        company_name: companyName,
        checksum_sha256: checksum,
        data,
      }
      const contents = JSON.stringify(file, null, 2)
      const blob = new Blob([contents], { type: 'application/json;charset=utf-8' })
      if (blob.size > MAX_FILE_SIZE) throw new Error('O backup ultrapassou o limite de 20 MB. Divida os dados ou solicite uma estratégia de backup ampliada.')
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `charmell-backup-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setFeedback({ type: 'success', message: `Backup gerado: ${countRecords(data)} registros em ${BACKUP_TABLES.length} tabelas. Guarde o arquivo em local seguro, fora deste computador.` })
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível gerar o backup.' })
    } finally {
      setExporting(false)
    }
  }

  async function inspectFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    setBackup(null)
    setFileName('')
    setConfirmation('')
    setFeedback(null)
    if (!file) return
    if (file.size > MAX_FILE_SIZE) {
      setFeedback({ type: 'error', message: 'O arquivo excede o limite de 20 MB.' })
      input.value = ''
      return
    }
    try {
      const parsed = JSON.parse(await file.text()) as BackupFile
      if (!parsed || parsed.format !== BACKUP_FORMAT || parsed.version !== BACKUP_VERSION || !parsed.company_id || !parsed.data) {
        throw new Error('Formato ou versão de backup não reconhecidos.')
      }
      if (parsed.company_id !== companyId) throw new Error('Este arquivo pertence a outra empresa. A restauração só é permitida na empresa de origem.')
      const keys = Object.keys(parsed.data).sort()
      const expected = [...BACKUP_TABLES].sort()
      if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
        throw new Error('O backup está incompleto ou contém tabelas não reconhecidas.')
      }
      for (const table of BACKUP_TABLES) {
        const rows = parsed.data[table]
        if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || row.company_id !== companyId)) {
          throw new Error(`Há dados inválidos ou de outra empresa na tabela ${table}.`)
        }
      }
      const calculated = await sha256(JSON.stringify(parsed.data))
      if (calculated !== parsed.checksum_sha256) throw new Error('A verificação de integridade falhou. O arquivo pode estar corrompido ou ter sido alterado.')
      setBackup(parsed)
      setFileName(file.name)
      setFeedback({ type: 'success', message: 'Arquivo validado. Nenhum dado foi alterado.' })
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível ler o arquivo.' })
      input.value = ''
    }
  }

  async function restoreBackup() {
    if (!supabase || !backup || !isAdmin || confirmation !== 'RESTAURAR') return
    setRestoring(true)
    setFeedback(null)
    const { data, error } = await supabase.rpc('restore_company_backup', {
      p_backup: backup as unknown as never,
      p_confirmation: confirmation,
    })
    setRestoring(false)
    if (error) {
      setFeedback({ type: 'error', message: error.message || 'A restauração foi recusada. Os dados atuais foram preservados pela transação.' })
      return
    }
    setFeedback({ type: 'success', message: `Restauração concluída. ${countRecords(backup.data)} registros foram enviados para restauração. Recarregue o sistema para atualizar os módulos.` })
    setBackup(null)
    setFileName('')
    setConfirmation('')
    if (fileInput.current) fileInput.current.value = ''
    void data
  }

  return (
    <section className="settings-card backup-restore-card">
      <div className="settings-card-head">
        <div className="settings-icon"><HardDriveDownload size={20}/></div>
        <div><h2>Backup e restauração</h2><p>Crie uma cópia local dos dados da empresa e recupere-a quando necessário.</p></div>
      </div>
      <div className="settings-divider"/>
      {!isAdmin ? <p className="permission-note">Somente o administrador pode criar ou restaurar backups.</p> : loadingCompany ? <p className="preferences-loading">Identificando a empresa...</p> : (
        <>
          <div className="backup-company-line"><ShieldCheck size={16}/><span>Empresa vinculada: <strong>{companyName}</strong></span></div>
          <div className="backup-actions-grid">
            <div className="backup-action-panel">
              <div className="backup-action-icon"><Download size={19}/></div>
              <h3>Gerar backup</h3>
              <p>Exporta os cadastros, estoque, compras, produção, vendas, caixa, consignação, financeiro e preferências da empresa para um arquivo JSON.</p>
              <button type="button" className="primary-button" onClick={() => void exportBackup()} disabled={exporting || !companyId}>
                <Download size={15}/>{exporting ? 'Preparando arquivo...' : 'Baixar backup'}
              </button>
            </div>
            <div className="backup-action-panel">
              <div className="backup-action-icon"><FileUp size={19}/></div>
              <h3>Restaurar backup</h3>
              <p>Selecione um arquivo gerado pelo Charmell ERP. A validação e a prévia acontecem antes de qualquer alteração.</p>
              <label className="secondary-button backup-file-picker"><FileCheck2 size={15}/>Selecionar arquivo<input ref={fileInput} type="file" accept="application/json,.json" onChange={event => void inspectFile(event)}/></label>
            </div>
          </div>

          {backup && (
            <div className="backup-preview">
              <div className="backup-preview-heading"><CheckCircle2 size={18}/><div><strong>Backup validado</strong><span>{fileName}</span></div></div>
              <div className="backup-preview-stats">
                <div><strong>{countRecords(backup.data).toLocaleString('pt-BR')}</strong><span>Registros</span></div>
                <div><strong>{BACKUP_TABLES.length}</strong><span>Tabelas</span></div>
                <div><strong>{new Date(backup.created_at).toLocaleString('pt-BR')}</strong><span>Data do backup</span></div>
              </div>
              <div className="backup-count-list">
                {BACKUP_TABLES.filter(table => backup.data[table].length > 0).map(table => (
                  <span key={table}>{table.replaceAll('_', ' ')} <b>{backup.data[table].length}</b></span>
                ))}
              </div>
              <div className="backup-restore-warning"><AlertTriangle size={17}/><p><strong>Atenção: restauração substitui os dados atuais desta empresa.</strong> A operação é executada em uma única transação. Se houver erro de integridade, o banco reverte a operação inteira. A conta de acesso e os usuários não são incluídos no arquivo.</p></div>
              <label className="backup-confirm-label">Para confirmar, digite <strong>RESTAURAR</strong>
                <input value={confirmation} onChange={event => setConfirmation(event.target.value.toUpperCase())} placeholder="Digite RESTAURAR" autoComplete="off"/>
              </label>
              <div className="backup-restore-footer">
                <button type="button" className="secondary-button" disabled={restoring} onClick={() => { setBackup(null); setFileName(''); setConfirmation(''); if (fileInput.current) fileInput.current.value = '' }}>Cancelar</button>
                <button type="button" className="danger-button" disabled={restoring || confirmation !== 'RESTAURAR'} onClick={() => void restoreBackup()}>{restoring ? 'Restaurando...' : 'Confirmar restauração'}</button>
              </div>
            </div>
          )}
        </>
      )}
      <div className="backup-security-note"><ShieldCheck size={17}/><div><strong>Proteção dos arquivos</strong><p>O backup é baixado diretamente no computador. Senhas, tokens, chaves secretas, contas de autenticação e vínculos de usuários não são exportados. Mantenha uma cópia em outro dispositivo ou armazenamento seguro.</p></div></div>
      {feedback && <div className={'reset-feedback ' + feedback.type}>{feedback.message}</div>}
      <p className="backup-limit-note">Formato JSON • Versão 1 • Limite atual de arquivo: 20 MB • Restauração restrita à empresa de origem</p>
    </section>
  )
}
