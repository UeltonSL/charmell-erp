import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, ArrowDownRight, ArrowUpRight, Check, Clock, Plus, RefreshCw, Search, Wallet, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Entry = {
  id: string; company_id: string; direction: 'income'|'expense'; description: string; category: string
  amount: number; due_date: string; origin_type: string; origin_id: string|null; notes: string|null
  is_cancelled: boolean; created_at: string
}
type Payment = { id: string; financial_entry_id: string; amount: number; payment_method: string; paid_at: string; notes: string|null; created_at: string }
const money = (v:number) => Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const dateToday = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-') }
const monthStart = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),'01'].join('-') }
const dateLabel = (v:string) => new Date(v+'T00:00:00').toLocaleDateString('pt-BR')
const methods = [{value:'cash',label:'Dinheiro'},{value:'pix',label:'Pix'},{value:'debit_card',label:'Cartão de débito'},{value:'credit_card',label:'Cartão de crédito'},{value:'bank_transfer',label:'Transferência'},{value:'other',label:'Outro'}]
const originLabel:Record<string,string> = {manual:'Manual',sale:'Venda',purchase:'Compra',consignment:'Consignação',cash_movement:'Movimentação de caixa',direct_sale:'Venda direta',customer_order:'Encomenda'}
const methodLabel:Record<string,string> = Object.fromEntries(methods.map(m=>[m.value,m.label]))

export default function FinanceModule() {
  const [companyId,setCompanyId]=useState('')
  const [entries,setEntries]=useState<Entry[]>([])
  const [payments,setPayments]=useState<Payment[]>([])
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [search,setSearch]=useState('')
  const [from,setFrom]=useState(monthStart())
  const [to,setTo]=useState(dateToday())
  const [showNew,setShowNew]=useState(false)
  const [direction,setDirection]=useState<'income'|'expense'>('expense')
  const [description,setDescription]=useState('')
  const [category,setCategory]=useState('')
  const [amount,setAmount]=useState('')
  const [dueDate,setDueDate]=useState(dateToday())
  const [notes,setNotes]=useState('')
  const [selected,setSelected]=useState<Entry|null>(null)
  const [paymentAmount,setPaymentAmount]=useState('')
  const [paymentMethod,setPaymentMethod]=useState('pix')
  const [paymentDate,setPaymentDate]=useState(dateToday())
  const [paymentNotes,setPaymentNotes]=useState('')

  const load=useCallback(async()=>{
    if(!supabase)return
    setLoading(true);setError('')
    const {data:userData,error:userError}=await supabase.auth.getUser()
    if(userError||!userData.user){setError('Não foi possível identificar o usuário conectado.');setLoading(false);return}
    const {data:member,error:memberError}=await supabase.from('company_members').select('company_id').eq('user_id',userData.user.id).eq('is_active',true).single()
    if(memberError||!member){setError('Empresa ativa não encontrada para este acesso.');setLoading(false);return}
    const company=member.company_id as string
    setCompanyId(company)
    const [entryRes,paymentRes]=await Promise.all([
      supabase.from('financial_entries').select('id,company_id,direction,description,category,amount,due_date,origin_type,origin_id,notes,is_cancelled,created_at').eq('company_id',company).order('due_date',{ascending:false}).order('created_at',{ascending:false}),
      supabase.from('financial_payments').select('id,financial_entry_id,amount,payment_method,paid_at,notes,created_at').eq('company_id',company).order('paid_at',{ascending:false}).order('created_at',{ascending:false})
    ])
    if(entryRes.error||paymentRes.error)setError(entryRes.error?.message||paymentRes.error?.message||'Falha ao carregar o financeiro.')
    else {setEntries((entryRes.data||[]) as Entry[]);setPayments((paymentRes.data||[]) as Payment[])}
    setLoading(false)
  },[])
  useEffect(()=>{void load()},[load])

  const paidByEntry=useMemo(()=>{
    const map=new Map<string,number>()
    payments.forEach(p=>map.set(p.financial_entry_id,(map.get(p.financial_entry_id)||0)+Number(p.amount||0)))
    return map
  },[payments])
  const paidOf=(entry:Entry)=>paidByEntry.get(entry.id)||0
  const outstanding=(entry:Entry)=>entry.is_cancelled?0:Math.max(0,Number(entry.amount)-paidOf(entry))
  const periodEntries=entries.filter(e=>e.due_date>=from&&e.due_date<=to)
  const filtered=periodEntries.filter(e=>[e.description,e.category,originLabel[e.origin_type]||e.origin_type].join(' ').toLowerCase().includes(search.toLowerCase()))
  const periodPayments=payments.filter(p=>p.paid_at>=from&&p.paid_at<=to)
  const incomeReceived=periodPayments.reduce((sum,p)=>{const e=entries.find(x=>x.id===p.financial_entry_id);return sum+(e&&!e.is_cancelled&&e.direction==='income'?Number(p.amount):0)},0)
  const expensePaid=periodPayments.reduce((sum,p)=>{const e=entries.find(x=>x.id===p.financial_entry_id);return sum+(e&&!e.is_cancelled&&e.direction==='expense'?Number(p.amount):0)},0)
  const toReceive=entries.filter(e=>e.direction==='income'&&!e.is_cancelled).reduce((s,e)=>s+outstanding(e),0)
  const toPay=entries.filter(e=>e.direction==='expense'&&!e.is_cancelled).reduce((s,e)=>s+outstanding(e),0)
  const result=incomeReceived-expensePaid

  function statusOf(e:Entry){
    if(e.is_cancelled)return 'Cancelado'
    const paid=paidOf(e),rest=outstanding(e)
    if(rest<=0)return 'Quitado'
    if(paid>0)return 'Parcial'
    if(e.due_date<dateToday())return 'Vencido'
    return 'Pendente'
  }
  function resetNew(){setShowNew(false);setDescription('');setCategory('');setAmount('');setDueDate(dateToday());setNotes('')}
  async function saveEntry(event:FormEvent){
    event.preventDefault()
    if(!supabase||!companyId)return
    if(!description.trim()||!category.trim()||Number(amount)<=0){setError('Informe descrição, categoria e valor maior que zero.');return}
    setBusy(true);setError('');setNotice('')
    const {error:saveError}=await supabase.from('financial_entries').insert({company_id:companyId,direction,description:description.trim(),category:category.trim(),amount:Number(amount),due_date:dueDate,origin_type:'manual',origin_id:null,notes:notes.trim()||null})
    setBusy(false)
    if(saveError){setError(saveError.message);return}
    resetNew();setNotice(direction==='income'?'Receita lançada com sucesso.':'Despesa lançada com sucesso.');await load()
  }
  function openDetails(entry:Entry){setSelected(entry);setPaymentAmount(outstanding(entry).toFixed(2));setPaymentMethod('pix');setPaymentDate(dateToday());setPaymentNotes('')}
  async function registerPayment(event:FormEvent){
    event.preventDefault()
    if(!supabase||!selected)return
    const value=Number(paymentAmount)
    if(value<=0||value>outstanding(selected)){setError('Informe um valor positivo que não ultrapasse o saldo pendente.');return}
    setBusy(true);setError('');setNotice('')
    const {error:payError}=await supabase.from('financial_payments').insert({company_id:selected.company_id,financial_entry_id:selected.id,amount:value,payment_method:paymentMethod,paid_at:paymentDate,notes:paymentNotes.trim()||null})
    setBusy(false)
    if(payError){setError(payError.message);return}
    setNotice(selected.direction==='income'?'Recebimento registrado.':'Pagamento registrado.')
    await load()
    const {data:refreshed}=await supabase.from('financial_entries').select('id,company_id,direction,description,category,amount,due_date,origin_type,origin_id,notes,is_cancelled,created_at').eq('id',selected.id).single()
    if(refreshed){setSelected(refreshed as Entry);setPaymentAmount(Math.max(0,Number(refreshed.amount)-paidOf(refreshed as Entry)-value).toFixed(2))}
  }

  return <div className="finance-module">
    <div className="welcome-row"><div><p className="eyebrow">GESTÃO • CONTROLE FINANCEIRO</p><h1>Financeiro</h1><p className="muted">Acompanhe receitas, despesas, pagamentos e valores pendentes da Charmell.</p></div><button className="secondary-button" onClick={()=>void load()}><RefreshCw size={14}/> Atualizar</button></div>
    {error&&<div className="catalog-error"><AlertCircle size={16}/>{error}</div>}
    {notice&&<div className="catalog-notice"><Check size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Fechar aviso"><X size={15}/></button></div>}
    <div className="finance-period"><div><label>De <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Até <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><button className="primary-button" onClick={()=>setShowNew(true)}><Plus size={15}/> Novo lançamento</button></div>
    <div className="finance-metrics">
      <article className="finance-metric income"><span>Recebido no período</span><strong>{money(incomeReceived)}</strong><small><ArrowDownRight size={14}/> Entradas efetivadas</small></article>
      <article className="finance-metric expense"><span>Pago no período</span><strong>{money(expensePaid)}</strong><small><ArrowUpRight size={14}/> Saídas efetivadas</small></article>
      <article className="finance-metric receivable"><span>A receber</span><strong>{money(toReceive)}</strong><small><Clock size={14}/> Saldo em aberto</small></article>
      <article className="finance-metric payable"><span>A pagar</span><strong>{money(toPay)}</strong><small><Clock size={14}/> Saldo em aberto</small></article>
      <article className="finance-metric result"><span>Resultado realizado</span><strong>{money(result)}</strong><small><Wallet size={14}/> Recebido menos pago</small></article>
    </div>
    <section className="finance-list-card">
      <div className="sales-panel-heading"><div><h2>Lançamentos financeiros</h2><p>Inclui registros manuais e lançamentos automáticos de vendas, compras e consignação.</p></div><label className="catalog-search"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar lançamento..."/></label></div>
      {loading?<div className="catalog-empty">Carregando financeiro...</div>:filtered.length?<div className="table-scroll"><table className="catalog-table finance-table"><thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria / origem</th><th>Valor</th><th>Pago / recebido</th><th>Em aberto</th><th>Status</th><th>Ação</th></tr></thead><tbody>{filtered.map(e=>{const paid=paidOf(e),rest=outstanding(e),status=statusOf(e);return <tr key={e.id}><td>{dateLabel(e.due_date)}</td><td><strong>{e.description}</strong>{e.notes&&<small>{e.notes}</small>}</td><td>{e.category}<small>{originLabel[e.origin_type]||e.origin_type}</small></td><td className={e.direction==='income'?'finance-positive':'finance-negative'}>{e.direction==='income'?'+':'−'} {money(e.amount)}</td><td>{money(paid)}</td><td><strong>{money(rest)}</strong></td><td><span className={'finance-status '+status.toLowerCase()}>{status}</span></td><td><button className="table-icon-button" title="Ver detalhes / registrar pagamento" onClick={()=>openDetails(e)}><Wallet size={15}/></button></td></tr>})}</tbody></table></div>:<div className="catalog-empty"><Wallet size={24}/><strong>Nenhum lançamento neste período</strong><span>Registre uma receita ou despesa, ou aguarde a integração automática dos módulos operacionais.</span><button className="primary-button" onClick={()=>setShowNew(true)}><Plus size={15}/> Novo lançamento</button></div>}
    </section>
    <p className="catalog-footnote">Vendas, compras recebidas e acertos de consignação geram lançamentos automaticamente. Os pagamentos ficam registrados em histórico e não podem ser apagados pelo sistema.</p>
    {showNew&&<div className="modal-backdrop" role="presentation"><section className="confirm-modal finance-modal" role="dialog" aria-modal="true"><button className="modal-close" onClick={resetNew}><X size={18}/></button><p className="eyebrow">FINANCEIRO • NOVO REGISTRO</p><h2>Novo lançamento</h2><form onSubmit={saveEntry}><div className="finance-direction"><button type="button" className={direction==='income'?'selected income':''} onClick={()=>setDirection('income')}><ArrowDownRight size={16}/> Receita</button><button type="button" className={direction==='expense'?'selected expense':''} onClick={()=>setDirection('expense')}><ArrowUpRight size={16}/> Despesa</button></div><label>Descrição *<input required value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex.: Conta de energia"/></label><label>Categoria *<input required value={category} onChange={e=>setCategory(e.target.value)} placeholder="Ex.: Despesas operacionais"/></label><div className="finance-form-row"><label>Valor (R$) *<input required type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>Vencimento *<input required type="date" value={dueDate} onChange={e=>setDueDate(e.target.value)}/></label></div><label>Observações<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)}/></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={resetNew}>Cancelar</button><button className="primary-button" disabled={busy}>{busy?'Salvando...':'Salvar lançamento'}</button></div></form></section></div>}
    {selected&&<div className="modal-backdrop" role="presentation"><section className="confirm-modal finance-modal finance-detail-modal" role="dialog" aria-modal="true"><button className="modal-close" onClick={()=>setSelected(null)}><X size={18}/></button><p className="eyebrow">DETALHES • {originLabel[selected.origin_type]||selected.origin_type}</p><h2>{selected.description}</h2><div className="finance-detail-summary"><div><span>Valor total</span><strong>{money(selected.amount)}</strong></div><div><span>{selected.direction==='income'?'Recebido':'Pago'}</span><strong>{money(paidOf(selected))}</strong></div><div><span>Saldo</span><strong>{money(outstanding(selected))}</strong></div></div><div className="finance-payment-history"><h3>Histórico de pagamentos</h3>{payments.filter(p=>p.financial_entry_id===selected.id).length?payments.filter(p=>p.financial_entry_id===selected.id).map(p=><div className="finance-payment-record" key={p.id}><div><strong>{money(p.amount)}</strong><span>{methodLabel[p.payment_method]||p.payment_method} • {dateLabel(p.paid_at)}</span></div>{p.notes&&<small>{p.notes}</small>}</div>):<p className="muted">Nenhum pagamento registrado.</p>}</div>{!selected.is_cancelled&&outstanding(selected)>0&&<form className="finance-payment-form" onSubmit={registerPayment}><h3>{selected.direction==='income'?'Registrar recebimento':'Registrar pagamento'}</h3><div className="finance-form-row"><label>Valor (R$)<input required type="number" min="0.01" max={outstanding(selected)} step="0.01" value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)}/></label><label>Data<input required type="date" value={paymentDate} onChange={e=>setPaymentDate(e.target.value)}/></label></div><label>Forma de pagamento<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}>{methods.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label><label>Observação<textarea rows={2} value={paymentNotes} onChange={e=>setPaymentNotes(e.target.value)}/></label><button className="primary-button" disabled={busy}>{busy?'Registrando...':'Confirmar '+(selected.direction==='income'?'recebimento':'pagamento')}</button></form>}</section></div>}
  </div>
}
