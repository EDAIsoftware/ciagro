'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { buildHojaXlsx, type HRoute } from '@/lib/hoja-xlsx'
import { FIRMAS } from '@/lib/firmas'

export type Tech = { id: string; name: string; area: string; phone: string; active: boolean; off_from: string | null; off_to: string | null; off_reason: string }
export type Veh = { id: string; name: string; plate: string; driver: string; area: string; odometer: number; km_next: number | null }
export type Route = { id: string; number: number; year: number; week: number; tech_id: string | null; support: string[]; vehicle_id: string | null; transport?: string; depart_date: string; depart_time: string | null; return_date: string | null; cash: number; work_days: number | null; status: 'borrador' | 'confirmada' | 'cerrada'; notes: string; created_by_name: string; created_at: string }
export type Req = { id: string; route_id: string | null; client: string; brand: string; machine: string; model: string; call_date: string | null; zone: string; contact: string; meeting_point: string; job: string; warranty: boolean; credit: boolean; priority: number; status: 'pendiente' | 'asignada' | 'hecha' | 'cancelada'; visit_date: string | null; amount: number | null; paid_date: string | null; pay_status?: '' | 'pendiente' | 'pagado'; pay_method?: string; visit_confirmed?: boolean; pos?: number; notes: string; created_by_name: string; created_at: string }
export type Client = { id: string; name: string; contact: string; zone: string; meeting_point: string; machines: { brand: string; machine: string; model: string }[] }
type Change = { id: string; who: string; what: string; at: string }
type Draft = { tech_id: string | null; support: string[]; vehicle_id: string | null; depart_date: string; return_date: string | null }

const GREEN = '#c6ff00', AMBER = '#ff8a00', RED = '#ef4444', VIOLET = '#a78bfa'
const PRI = ['', '#ff0000', '#ffd400', '#34a853']
const PRIL = ['', 'Alta', 'Normal', 'Baja']
// Orden de las visitas en la ruta y en el documento: primero el orden manual (si se movieron), luego prioridad 1, 2, 3 y fecha de visita
const byOrder = (a: Req, b: Req) => Number(!((a.pos ?? 0) > 0)) - Number(!((b.pos ?? 0) > 0)) || (a.pos ?? 0) - (b.pos ?? 0) || a.priority - b.priority || (a.visit_date ?? '9').localeCompare(b.visit_date ?? '9') || a.client.localeCompare(b.client)
const inp = 'h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#00d2ff]'
const btn = 'h-9 rounded-lg border border-white/15 px-3 text-xs font-semibold text-slate-300 hover:bg-white/5'
const DN = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = () => ymd(new Date())
const fmtD = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—')
const end = (r: { depart_date: string; return_date: string | null }) => r.return_date || r.depart_date
const overlap = (a: Draft, b: { depart_date: string; return_date: string | null }) => a.depart_date <= end(b) && b.depart_date <= end({ depart_date: a.depart_date, return_date: a.return_date })
function isoWeek(s: string) {
  const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3)
  const f = new Date(Date.UTC(d.getUTCFullYear(), 0, 4))
  return { year: d.getUTCFullYear(), week: 1 + Math.round(((d.getTime() - f.getTime()) / 864e5 - 3 + ((f.getUTCDay() + 6) % 7)) / 7) }
}
function workDays(a: string, b: string) { let n = 0; for (let t = Date.parse(a); t <= Date.parse(b); t += 864e5) { const g = new Date(t).getUTCDay(); if (g !== 0 && g !== 6) n++ } return n }

function Lab({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-2"><span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t}</span>{children}</label>
}
function Modal({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="no-print fixed inset-0 z-[60] flex items-end justify-center bg-[#05070c]/80 backdrop-blur-sm sm:items-center sm:p-6"><div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#111a2a] sm:rounded-2xl">
    <div className="flex items-center justify-between border-b border-white/[0.07] p-5"><div><h2 className="text-lg font-semibold text-white">{title}</h2>{sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}</div><button onClick={onClose} aria-label="Cerrar" className="text-slate-500 hover:text-white"><X className="size-5" /></button></div>
    <div className="p-5">{children}</div></div></div>
}
const Chip = ({ c, t }: { c: string; t: string }) => <span className="rounded-md px-2 py-1 text-[11px] font-bold" style={{ background: c + '22', color: c }}>{t}</span>

type Ctx = { techs: Tech[]; vehs: Veh[]; routes: Route[]; who: string; techState: (t: Tech, d?: string) => { l: string; c: string }; vehState: (v: Veh, d?: string) => { l: string; c: string }; warn: (r: Draft, selfId: string | null) => string[]; tName: (id?: string | null) => string; vOf: (id?: string | null) => Veh | undefined; log: (id: string, what: string) => PromiseLike<unknown>; load: () => Promise<void>; open: (id: string) => void; back: () => void }
const Warn = ({ list }: { list: string[] }) => list.length ? <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">{list.map((w, i) => <p key={i} className="py-0.5">⚠ {w}</p>)}</div> : null
const iwInfo = (d: string) => { const w = isoWeek(d); return <p className="text-xs text-slate-500 sm:col-span-2">Semana {w.week} del {w.year}. El número de ruta se asigna solo al crear.</p> }

function RouteForm({ r, c }: { r: Route | null; c: Ctx }) {
  const { techs, vehs, routes, who, techState, vehState, warn, tName, vOf, log, load, open, back } = c
  const [d, setD] = useState({ tech_id: r?.tech_id ?? '', support: r?.support ?? [] as string[], vehicle_id: r?.vehicle_id ?? '', transport: r?.transport ?? '', depart_date: r?.depart_date ?? today(), depart_time: r?.depart_time?.slice(0, 5) ?? '', return_date: r?.return_date ?? '', cash: String(r?.cash ?? ''), days: r?.work_days != null ? String(r.work_days) : '', notes: r?.notes ?? '', num: String(r?.number ?? (routes.length ? Math.max(...routes.map(x => x.number)) + 1 : 384)) })
  const [e, setE] = useState('')
  const auto = d.return_date && d.return_date >= d.depart_date ? workDays(d.depart_date, d.return_date) : null
  const ws = warn({ tech_id: d.tech_id || null, support: d.support, vehicle_id: d.vehicle_id || null, depart_date: d.depart_date, return_date: d.return_date || null }, r?.id ?? null)
  const act = techs.filter(t => t.active)
  const busy = useRef(false)
  const [saving, setSaving] = useState(false)
  // Evita que un doble clic (o un clic mientras carga) cree la ruta dos veces
  async function save() {
    if (busy.current) return
    busy.current = true; setSaving(true)
    try { await doSave() } finally { busy.current = false; setSaving(false) }
  }
  async function doSave() {
    if (!d.tech_id || (!d.vehicle_id && d.transport !== 'Bus') || !d.depart_date) return setE('Elige el técnico, la camioneta (o Bus) y la fecha de salida.')
    if (d.return_date && d.return_date < d.depart_date) return setE('El retorno no puede ser antes de la salida.')
    const n = Math.round(+d.num)
    if (!(n > 0)) return setE('Escribe el número de la ruta.')
    if (routes.some(x => x.number === n && x.id !== r?.id)) return setE(`Ya existe la ruta ${n}. Escribe otro número.`)
    const iw = isoWeek(d.depart_date)
    const body = { number: n, tech_id: d.tech_id, support: d.support.filter(x => x !== d.tech_id), vehicle_id: d.vehicle_id || null, transport: d.transport, depart_date: d.depart_date, depart_time: d.depart_time || null, return_date: d.return_date || null, cash: +d.cash || 0, work_days: d.days ? +d.days : auto, notes: d.notes.trim(), year: iw.year, week: iw.week }
    if (r) {
      const { error } = await supabase.from('rt_routes').update(body).eq('id', r.id)
      if (error) return setE(error.message)
      const ch: string[] = []
      if (r.tech_id !== body.tech_id) ch.push(`Técnico: ${tName(r.tech_id)} → ${tName(body.tech_id)}`)
      if (r.support.join() !== body.support.join()) ch.push(`Apoyo: ${r.support.map(tName).join(', ') || '-'} → ${body.support.map(tName).join(', ') || '-'}`)
      if (r.vehicle_id !== body.vehicle_id || (r.transport ?? '') !== body.transport) ch.push(`Camioneta: ${vOf(r.vehicle_id)?.plate ?? (r.transport || '-')} → ${vOf(body.vehicle_id)?.plate ?? (body.transport || '-')}`)
      if (r.depart_date !== body.depart_date || (r.depart_time ?? '').slice(0, 5) !== (body.depart_time ?? '')) ch.push(`Salida: ${fmtD(r.depart_date)} → ${fmtD(body.depart_date)} ${body.depart_time ?? ''}`)
      if ((r.return_date ?? '') !== (body.return_date ?? '')) ch.push(`Retorno: ${fmtD(r.return_date)} → ${fmtD(body.return_date)}`)
      if (r.cash !== body.cash) ch.push(`Efectivo: ${r.cash} → ${body.cash} Bs`)
      if (r.number !== body.number) ch.push(`Número de ruta: ${r.number} → ${body.number}`)
      if (ch.length) await log(r.id, ch.join(' · '))
      await load(); open(r.id)
    } else {
      const { data, error } = await supabase.from('rt_routes').insert({ ...body, created_by_name: who }).select('id').single()
      if (error) return setE(error.message)
      await log(data.id, 'Creó la ruta'); await load(); open(data.id)
    }
  }
  const [newSup, setNewSup] = useState('')
  const [newTech, setNewTech] = useState('')
  // Agrega un nombre nuevo de apoyo (queda guardado en Técnicos) o elige uno que ya existe
  async function addSup(asTech = false) {
    const name = (asTech ? newTech : newSup).trim().replace(/\s+/g, ' ')
    if (!name) return
    const ex = techs.find(t => norm(t.name) === norm(name))
    if (ex) {
      if (!ex.active) return setE('Ese nombre ya existe pero está inactivo. Actívalo en la pestaña Técnicos.')
      if (asTech) setD({ ...d, tech_id: ex.id, support: d.support.filter(i => i !== ex.id) })
      else if (ex.id !== d.tech_id && !d.support.includes(ex.id)) setD({ ...d, support: [...d.support, ex.id] })
      return asTech ? setNewTech('') : setNewSup('')
    }
    const { data, error } = await supabase.from('rt_technicians').insert({ name, area: 'Apoyo' }).select('id').single()
    if (error || !data) return setE(error?.message ?? 'No se pudo agregar el nombre.')
    await load()
    setD(x => asTech ? { ...x, tech_id: data.id } : { ...x, support: [...x.support, data.id] }); asTech ? setNewTech('') : setNewSup(''); setE('')
  }
  const toggleSup = (id: string) => setD({ ...d, support: d.support.includes(id) ? d.support.filter(x => x !== id) : [...d.support, id] })
  return <div className="no-print mx-auto max-w-2xl">
    <button onClick={() => (r ? open(r.id) : back())} className="mb-4 flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft className="size-4" />Volver</button>
    <h2 className="text-2xl font-semibold text-white">{r ? `Editar ruta ${r.number}` : 'Nueva ruta'}</h2>
    <div className="frost-card mt-5 grid gap-4 p-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><Lab t="Nº de ruta (hoja)"><input type="number" inputMode="numeric" className={inp} value={d.num} onChange={x => setD({ ...d, num: x.target.value })} /></Lab><p className="mt-1 text-[11px] text-slate-500">Se propone el siguiente número. Puedes cambiarlo para seguir con el de tu Excel; la próxima ruta continuará desde ahí.</p></div>
      <Lab t="Técnico asignado"><select className={inp} value={d.tech_id} onChange={x => setD({ ...d, tech_id: x.target.value })}><option value="" className="bg-[#111a2a]">Elegir…</option>{act.map(t => { const s = techState(t, d.depart_date); return <option key={t.id} value={t.id} className="bg-[#111a2a]">{t.name} · {s.l}</option> })}</select><div className="mt-2 flex gap-2"><input value={newTech} onChange={x => setNewTech(x.target.value)} onKeyDown={x => { if (x.key === 'Enter') { x.preventDefault(); addSup(true) } }} placeholder="¿No está en la lista? Escribe el nombre para agregarlo…" className={inp} /><button type="button" onClick={() => addSup(true)} className="shrink-0 rounded-xl border border-[#c6ff00]/40 px-4 text-xs font-bold text-[#c6ff00] hover:bg-[#c6ff00]/10">Agregar</button></div></Lab>
      <Lab t="Camioneta"><select className={inp} value={d.transport === 'Bus' ? '__bus__' : d.vehicle_id} onChange={x => x.target.value === '__bus__' ? setD({ ...d, vehicle_id: '', transport: 'Bus' }) : setD({ ...d, vehicle_id: x.target.value, transport: '' })}><option value="" className="bg-[#111a2a]">Elegir…</option><option value="__bus__" className="bg-[#111a2a]">Bus (sin camioneta)</option>{[...vehs].sort((a, b) => Number(b.area === 'Servicio') - Number(a.area === 'Servicio') || a.plate.localeCompare(b.plate)).map(v => <option key={v.id} value={v.id} className="bg-[#111a2a]">{v.plate} · {v.name} · {vehState(v, d.depart_date).l}</option>)}</select></Lab>
      <div className="sm:col-span-2"><Lab t="Técnicos de apoyo"><div className="flex flex-wrap gap-2">{act.filter(t => t.id !== d.tech_id).map(t => <button type="button" key={t.id} onClick={() => toggleSup(t.id)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${d.support.includes(t.id) ? 'border-[#c6ff00] bg-[#c6ff00]/10 text-[#c6ff00]' : 'border-white/10 text-slate-400'}`}>{t.name}</button>)}</div><div className="mt-3 flex gap-2"><input value={newSup} onChange={x => setNewSup(x.target.value)} onKeyDown={x => { if (x.key === 'Enter') { x.preventDefault(); addSup(false) } }} placeholder="Agregar otro nombre de apoyo…" className={inp} /><button type="button" onClick={() => addSup(false)} className="shrink-0 rounded-xl border border-[#c6ff00]/40 px-4 text-xs font-bold text-[#c6ff00] hover:bg-[#c6ff00]/10">Agregar</button></div></Lab></div>
      <Lab t="Fecha de salida"><input type="date" className={inp} value={d.depart_date} onChange={x => setD({ ...d, depart_date: x.target.value })} /></Lab><Lab t="Hora de salida"><input type="time" className={inp} value={d.depart_time} onChange={x => setD({ ...d, depart_time: x.target.value })} /></Lab>
      <Lab t="Retorno estimado"><input type="date" className={inp} value={d.return_date} onChange={x => setD({ ...d, return_date: x.target.value })} /></Lab><Lab t={`Días laborales${auto != null ? ` (calculado: ${auto})` : ''}`}><input type="number" className={inp} value={d.days} placeholder={auto != null ? String(auto) : ''} onChange={x => setD({ ...d, days: x.target.value })} /></Lab>
      <Lab t="Efectivo asignado (Bs)"><input type="number" inputMode="decimal" className={inp} value={d.cash} onChange={x => setD({ ...d, cash: x.target.value })} /></Lab><Lab t="Observaciones"><TextIn value={d.notes} onChange={v => setD({ ...d, notes: v })} /></Lab>
      {iwInfo(d.depart_date)}</div>
    <div className="mt-4"><Warn list={ws} /></div>
    {e && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{e}</p>}
    <button onClick={save} disabled={saving} className="mt-5 h-12 w-full rounded-xl text-sm font-bold text-[#0b0f17] disabled:opacity-50" style={{ background: GREEN }}>{saving ? 'Guardando…' : r ? 'Guardar cambios' : 'Crear ruta'}</button>
  </div>
}

// Solo se trabaja con estas marcas. Modelos y máquinas tomados de la planilla de rutas; lo nuevo que se registre se sugiere solo.
const MARCAS = ['New Holland', 'Develon', 'Bobcat', 'Kubota', 'Crucianelli', 'Penha', 'Baldan']
const CATALOGO: Record<string, { maq: string[]; mod: string[] }> = {
  'New Holland': { maq: ['Tractor'], mod: ['6630', '8030', 'T5070', 'T6.130', 'T7.150', 'T7.180', 'T7.200', 'TM150'] },
  Develon: { maq: ['Excavadora'], mod: ['DX225LCA-7M', 'DX225LCA'] },
  Bobcat: { maq: ['Minicargador'], mod: [] },
}
const MAQ_GENERICAS = ['Tractor', 'Excavadora', 'Cosechadora', 'Pala cargadora', 'Minicargador', 'Pulverizadora', 'Sembradora', 'Desbrozadora', 'Trasplantadora']
export type CatItem = { id: string; kind: 'marca' | 'maquina' | 'modelo'; brand: string; name: string }
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
function TextIn({ value, onChange, options, onPick, onCommit, placeholder, area, mode, max }: { max?: number; value: string; onChange: (v: string) => void; options?: string[]; onPick?: (v: string) => void; onCommit?: (v: string) => void; placeholder?: string; area?: boolean; mode?: 'text' | 'tel' | 'numeric' }) {
  const [open, setOpen] = useState(false)
  const v = norm(value.trim())
  const list = (options ?? []).filter(o => o && norm(o) !== v && (!v || norm(o).includes(v))).slice(0, max ?? 6)
  const common = { value, placeholder, inputMode: mode, style: { paddingRight: 40 }, onFocus: () => setOpen(true), onBlur: () => { setTimeout(() => setOpen(false), 150); onCommit?.(value) } }
  return <div className="relative">
    {area ? <textarea {...common} className={inp + ' h-24 py-3'} onChange={e => onChange(e.target.value)} /> : <input {...common} className={inp} onChange={e => onChange(e.target.value)} />}
    {value && <button type="button" aria-label="Borrar todo el texto" onMouseDown={e => e.preventDefault()} onClick={() => onChange('')} className="absolute right-2 top-2.5 grid size-7 place-items-center rounded-full bg-white/10 text-base leading-none text-slate-200 hover:bg-white/20">×</button>}
    {open && list.length > 0 && <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-white/10 bg-[#111a2a] shadow-xl">{list.map(o => <button type="button" key={o} onMouseDown={e => e.preventDefault()} onClick={() => { onChange(o); onPick?.(o); setOpen(false) }} className="block w-full px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-white/5">{o}</button>)}</div>}
  </div>
}

// Devuelve a su ruta las visitas que se habían agregado y hoy figuran en pendientes (por el cierre anterior)
function RecoverModal({ route, cands, onClose, onDone }: { route: Route; cands: { q: Req; pre: boolean }[]; onClose: () => void; onDone: (qs: Req[]) => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set(cands.filter(c => c.pre).map(c => c.q.id)))
  const [done, setDone] = useState(route.status === 'cerrada')
  const [err, setErr] = useState('')
  async function save() {
    const chosen = cands.map(c => c.q).filter(q => sel.has(q.id))
    if (!chosen.length) return setErr('Elige al menos una visita.')
    const { error } = await supabase.from('rt_requests').update({ route_id: route.id, status: done ? 'hecha' : 'asignada', visit_date: route.depart_date, pos: 0 }).in('id', chosen.map(q => q.id))
    if (error) return setErr(error.message)
    onDone(chosen); onClose()
  }
  return <Modal title={`Recuperar visitas · ruta ${route.number}`} sub="Visitas de esta ruta que hoy están en Solicitudes pendientes" onClose={onClose}><div className="flex flex-col gap-3">
    {cands.map(({ q }) => <label key={q.id} className="flex items-start gap-3 rounded-xl border border-white/10 p-3 text-sm text-slate-200"><input type="checkbox" className="mt-1 size-5 shrink-0" checked={sel.has(q.id)} onChange={e => setSel(o => { const n = new Set(o); e.target.checked ? n.add(q.id) : n.delete(q.id); return n })} /><span><b className="text-white">{q.client}</b><span className="block text-xs text-slate-400">{[q.brand, q.machine, q.model].filter(Boolean).join(' ')} · {q.job.slice(0, 90)}</span></span></label>)}
    {route.status === 'cerrada' && <label className="flex items-center gap-3 text-sm text-slate-200"><input type="checkbox" className="size-5" checked={done} onChange={e => setDone(e.target.checked)} />Marcarlas como hechas (la ruta ya está cerrada)</label>}
    {err && <p className="text-xs text-red-300">{err}</p>}
    <div className="flex justify-end gap-2"><button onClick={onClose} className="px-3 text-xs text-slate-400">Cancelar</button><button onClick={save} className="rounded-xl px-4 py-2.5 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}>Devolver a la ruta</button></div>
  </div></Modal>
}

function TechForm({ t, onClose, onDone }: { t: Tech | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: t?.name ?? '', area: t?.area ?? '', phone: t?.phone ?? '', active: t?.active ?? true, from: t?.off_from ?? '', to: t?.off_to ?? '', why: t?.off_reason || 'Vacación' })
  const [err, setErr] = useState('')
  async function save() {
    if (!f.name.trim()) return setErr('Escribe el nombre.')
    if ((f.from && !f.to) || (!f.from && f.to) || (f.from && f.to < f.from)) return setErr('Revisa las fechas de ausencia.')
    const body = { name: f.name.trim(), area: f.area.trim(), phone: f.phone.trim(), active: f.active, off_from: f.from || null, off_to: f.to || null, off_reason: f.from ? f.why : '' }
    const { error } = t ? await supabase.from('rt_technicians').update(body).eq('id', t.id) : await supabase.from('rt_technicians').insert(body)
    if (error) return setErr(error.code === '23505' ? 'Ya existe un técnico con ese nombre.' : error.message)
    onDone(); onClose()
  }
  return <Modal title={t ? 'Editar técnico' : 'Agregar técnico'} onClose={onClose}><div className="grid gap-4 sm:grid-cols-2">
    <Lab t="Nombre"><TextIn value={f.name} onChange={v => setF({ ...f, name: v })} /></Lab>
    <Lab t="Área"><input className={inp} list="areas-rt" value={f.area} onChange={e => setF({ ...f, area: e.target.value })} /></Lab>
    <datalist id="areas-rt">{['Tractores', 'Cosechadoras', 'Maq. pesadas', 'Electricidad', 'Equipos livianos', 'Otros', 'Ayudante'].map(a => <option key={a} value={a} />)}</datalist>
    <Lab t="Teléfono (opcional)"><TextIn mode="tel" value={f.phone} onChange={v => setF({ ...f, phone: v })} /></Lab>
    <label className="flex items-center gap-2 pt-6 text-sm text-slate-300"><input type="checkbox" className="size-5" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />Activo</label>
    <Lab t="Ausente desde"><input type="date" className={inp} value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></Lab><Lab t="Hasta"><input type="date" className={inp} value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></Lab>
    <div className="sm:col-span-2"><Lab t="Motivo de la ausencia"><select className={inp} value={f.why} onChange={e => setF({ ...f, why: e.target.value })}><option className="bg-[#111a2a]">Vacación</option><option className="bg-[#111a2a]">No disponible</option></select></Lab></div>
    {err && <p className="text-xs text-red-300 sm:col-span-2">{err}</p>}
    <div className="flex justify-end gap-2 sm:col-span-2"><button onClick={onClose} className="px-3 text-xs text-slate-400">Cancelar</button><button onClick={save} className="rounded-xl px-4 py-2.5 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}>Guardar</button></div></div></Modal>
}

type SK = 'client' | 'brand' | 'machine' | 'model' | 'zone' | 'contact' | 'meet' | 'job'
const payChip = (q: Req) => q.pay_status === 'pendiente' ? <Chip c={RED} t="Pendiente de pago" /> : q.pay_status === 'pagado' ? <Chip c={GREEN} t={q.pay_method === 'saldo' ? 'Pagado · Saldo a favor' : 'Pagado'} /> : null

function ReqForm({ q, route, history, clients, catalog, isAdmin, who, onClose, onDone }: { q: Req | null; route: Route | null; history: Req[]; clients: Client[]; catalog: CatItem[]; isAdmin: boolean; who: string; onClose: () => void; onDone: (what?: string) => void }) {
  const assigned = !!(route || q?.route_id)
  const [f, setF] = useState({ client: q?.client ?? '', brand: q?.brand ?? '', machine: q?.machine ?? '', model: q?.model ?? '', call: q?.call_date ?? today(), zone: q?.zone ?? '', contact: q?.contact ?? '', meet: q?.meeting_point ?? '', job: q?.job ?? '', warranty: q?.warranty ?? false, credit: q?.credit ?? false, pri: String(q?.priority ?? 2), visit: q?.visit_date ?? '', vc: !!q?.visit_confirmed, amount: q?.amount != null ? String(q.amount) : '', paid: q?.paid_date ?? '', done: q?.status === 'hecha', pay: (q?.pay_status ?? '') as '' | 'pendiente' | 'pagado', pm: q?.pay_method === 'saldo' ? 'saldo' : '' })
  const [err, setErr] = useState('')
  const uniq = (xs: (string | null | undefined)[]) => Array.from(new Set(xs.filter((x): x is string => !!x && !!x.trim())))
  const set = (k: SK, v: string) => setF(p => ({ ...p, [k]: v }))
  const allBrands = uniq([...MARCAS, ...catalog.filter(c => c.kind === 'marca').map(c => c.name)])
  const [newB, setNewB] = useState(false)
  const canon = (b: string) => allBrands.find(m => norm(m) === norm(b)) ?? b
  const cat = CATALOGO[canon(f.brand)]
  const sameBrand = (h: Req) => !f.brand || norm(h.brand) === norm(f.brand)
  const marcas = f.brand && !allBrands.some(m => norm(m) === norm(f.brand)) && !newB ? [...allBrands, f.brand] : allBrands
  const catMaq = catalog.filter(c => c.kind === 'maquina').map(c => c.name)
  const catMod = catalog.filter(c => c.kind === 'modelo' && norm(c.brand) === norm(f.brand)).map(c => c.name)
  function pickBrand(v: string) { setF(p => ({ ...p, brand: v, model: '', machine: CATALOGO[v]?.maq.length === 1 ? CATALOGO[v].maq[0] : p.machine })) }
  const mine = history.filter(h => f.client.trim() && norm(h.client) === norm(f.client))
  const known = f.client.trim() ? clients.find(c => norm(c.name) === norm(f.client)) : undefined
  const pts = uniq([...mine.map(h => h.meeting_point), known?.meeting_point])
  const combos = uniq([...mine.map(h => [h.brand, h.machine, h.model].join('|')), ...(known?.machines ?? []).map(m => [m.brand, m.machine, m.model].join('|'))]).map(c => c.split('|')).filter(c => c.some(Boolean))
  // Al elegir un cliente conocido se completan zona, contacto, punto de encuentro (si tiene uno solo) y máquina (si tiene una sola)
  function fill(name: string) {
    if (q) return
    const rs = history.filter(h => norm(h.client) === norm(name)), cl = clients.find(c => norm(c.name) === norm(name))
    if (!rs.length && !cl) return
    const pts = uniq([...rs.map(r => r.meeting_point), cl?.meeting_point]), l = rs[0]
    const cs = uniq([...rs.map(r => [r.brand, r.machine, r.model].join('|')), ...(cl?.machines ?? []).map(m => [m.brand, m.machine, m.model].join('|'))]).filter(c => c.split('|').some(Boolean))
    const one = cs.length === 1 ? cs[0].split('|') : null
    setF(p => ({ ...p, client: l?.client ?? cl!.name, zone: p.zone || l?.zone || cl?.zone || '', contact: p.contact || l?.contact || cl?.contact || '', meet: p.meet || (pts.length === 1 ? pts[0] : ''), ...(one && !p.machine && !p.model && !p.brand ? { brand: canon(one[0]), machine: one[1], model: one[2] } : {}) }))
  }
  // Guarda o actualiza el cliente y sus máquinas para que aparezcan la próxima vez
  async function remember(b: { client: string; brand: string; machine: string; model: string; zone: string; contact: string; meeting_point: string }) {
    const ex = clients.find(c => norm(c.name) === norm(b.client)), machines = [...(ex?.machines ?? [])]
    if ((b.brand || b.machine || b.model) && !machines.some(m => norm(m.brand) === norm(b.brand) && norm(m.machine) === norm(b.machine) && norm(m.model) === norm(b.model))) machines.push({ brand: b.brand, machine: b.machine, model: b.model })
    const row = { name: ex?.name ?? b.client, contact: b.contact || ex?.contact || '', zone: b.zone || ex?.zone || '', meeting_point: b.meeting_point || ex?.meeting_point || '', machines }
    await (ex ? supabase.from('rt_clients').update(row).eq('id', ex.id) : supabase.from('rt_clients').insert(row))
  }
  // Lo que se escribe y no estaba en las listas se guarda para la próxima vez
  async function addCatalog(b: { brand: string; machine: string; model: string }) {
    const cb = CATALOGO[canon(b.brand)], rows: { kind: string; brand: string; name: string }[] = []
    if (b.brand && !allBrands.some(m => norm(m) === norm(b.brand))) rows.push({ kind: 'marca', brand: '', name: b.brand })
    if (b.machine && ![...MAQ_GENERICAS, ...(cb?.maq ?? []), ...catalog.filter(c => c.kind === 'maquina').map(c => c.name)].some(m => norm(m) === norm(b.machine))) rows.push({ kind: 'maquina', brand: '', name: b.machine })
    if (b.model && b.brand && ![...(cb?.mod ?? []), ...catalog.filter(c => c.kind === 'modelo' && norm(c.brand) === norm(b.brand)).map(c => c.name)].some(m => norm(m) === norm(b.model))) rows.push({ kind: 'modelo', brand: canon(b.brand), name: b.model })
    if (rows.length) await supabase.from('rt_catalog').insert(rows)
  }
  async function del() {
    if (!q || !confirm(`¿Eliminar la solicitud de ${q.client}? No se puede deshacer.`)) return
    const { data, error } = await supabase.from('rt_requests').delete().eq('id', q.id).select('id')
    if (error) return setErr(error.message)
    if (!data?.length) return setErr('No se pudo eliminar: solo el administrador puede hacerlo.')
    onDone(`Eliminó la solicitud: ${q.client}`); onClose()
  }
  const busy = useRef(false)
  const [saving, setSaving] = useState(false)
  async function save() {
    if (busy.current) return
    busy.current = true; setSaving(true)
    try { await doSave() } finally { busy.current = false; setSaving(false) }
  }
  async function doSave() {
    if (!f.client.trim()) return setErr('Escribe el cliente.')
    if (f.pay === 'pagado' && f.pm !== 'saldo' && !f.amount) return setErr('Escribe el monto cancelado.')
    if (!f.job.trim()) return setErr('Escribe el trabajo solicitado.')
    const rid = route?.id ?? q?.route_id ?? null
    const body = { client: f.client.trim(), brand: f.brand.trim(), machine: f.machine.trim(), model: f.model.trim(), call_date: f.call || null, zone: f.zone.trim(), contact: f.contact.trim(), meeting_point: f.meet.trim(), job: f.job.trim(), warranty: f.warranty, credit: f.credit, priority: +f.pri, route_id: rid, status: !rid ? (q?.status === 'cancelada' ? 'cancelada' : 'pendiente') : f.done ? 'hecha' : 'asignada', visit_date: rid ? f.visit || null : null, visit_confirmed: rid && f.visit ? f.vc : false, amount: f.pay === 'pagado' && f.pm === 'saldo' ? null : f.amount ? +f.amount : null, paid_date: f.pay === 'pagado' ? f.paid || today() : null, pay_status: f.pay, pay_method: f.pay === 'pagado' ? f.pm : '' }
    const { error } = q ? await supabase.from('rt_requests').update(body).eq('id', q.id) : await supabase.from('rt_requests').insert({ ...body, created_by_name: who })
    if (error) return setErr(error.message)
    await remember(body)
    await addCatalog(body)
    onDone(`${q ? 'Editó' : 'Agregó'} la visita: ${body.client}`); onClose()
  }
  const sel = (k: 'warranty' | 'credit') => <select className={inp} value={f[k] ? 'si' : 'no'} onChange={e => setF({ ...f, [k]: e.target.value === 'si' })}><option value="no" className="bg-[#111a2a]">No</option><option value="si" className="bg-[#111a2a]">Sí</option></select>
  return <Modal title={q ? 'Editar solicitud' : 'Nueva solicitud'} sub={route ? `Se agrega a la ruta ${route.number}` : undefined} onClose={onClose}><div className="grid gap-4 sm:grid-cols-2">
    <div className="sm:col-span-2"><Lab t="Cliente"><TextIn value={f.client} onChange={v => set('client', v)} options={uniq([...history.map(h => h.client), ...clients.map(c => c.name)])} onPick={fill} onCommit={fill} placeholder="Escribe una letra y elige" /></Lab></div>
    {combos.length > 0 && <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><span className="w-full text-[10px] font-semibold uppercase tracking-wider text-slate-500">Máquinas de este cliente (toca una para llenar los datos)</span>{combos.map((c, i) => { const on = norm(f.brand) === norm(c[0]) && norm(f.machine) === norm(c[1]) && norm(f.model) === norm(c[2]); return <button type="button" key={i} onClick={() => setF(p => ({ ...p, brand: canon(c[0]), machine: c[1], model: c[2] }))} className={`rounded-full border px-3 py-1.5 text-xs ${on ? 'border-[#c6ff00] bg-[#c6ff00]/10 text-[#c6ff00]' : 'border-white/15 text-slate-300 hover:border-[#c6ff00]'}`}>{c.filter(Boolean).join(' · ')}</button> })}<button type="button" onClick={() => setF(p => ({ ...p, brand: '', machine: '', model: '' }))} className="rounded-full border border-dashed border-white/20 px-3 py-1.5 text-xs text-slate-400 hover:text-white">+ Otra máquina</button></div>}
    <Lab t="Marca">{newB ? <div className="flex items-center gap-2"><div className="flex-1"><TextIn value={f.brand} onChange={v => set('brand', v)} placeholder="Escribe la marca nueva" /></div><button type="button" onClick={() => { setNewB(false); set('brand', '') }} className="shrink-0 text-xs text-slate-400 underline">Ver lista</button></div> : <select className={inp} value={f.brand} onChange={e => e.target.value === '__otra__' ? (setNewB(true), set('brand', '')) : pickBrand(e.target.value)}><option value="" className="bg-[#111a2a]">Elegir marca…</option>{marcas.map(m => <option key={m} value={m} className="bg-[#111a2a]">{m}</option>)}<option value="__otra__" className="bg-[#111a2a]">+ Otra marca (escribir)…</option></select>}</Lab>
    <Lab t="Máquina"><TextIn value={f.machine} onChange={v => set('machine', v)} options={uniq([...mine.filter(sameBrand).map(h => h.machine), ...(cat ? cat.maq : []), ...MAQ_GENERICAS, ...catMaq, ...history.filter(sameBrand).map(h => h.machine)])} max={40} placeholder="Elige de la lista o escribe" /></Lab>
    <Lab t={f.brand ? `Modelo (${f.brand})` : 'Modelo'}><TextIn value={f.model} onChange={v => set('model', v)} options={uniq([...mine.filter(sameBrand).map(h => h.model), ...(cat ? cat.mod : []), ...catMod, ...history.filter(sameBrand).map(h => h.model)])} max={40} placeholder="Elige de la lista o escribe" /></Lab>
    <Lab t="Fecha de llamada"><input type="date" className={inp} value={f.call} onChange={e => setF({ ...f, call: e.target.value })} /></Lab>
    <Lab t="Zona"><TextIn value={f.zone} onChange={v => set('zone', v)} options={uniq([...mine.map(h => h.zone), ...history.map(h => h.zone), 'Norte', 'Este', 'Sur', 'Oeste'])} /></Lab>
    <Lab t="Contacto (teléfono y nombre)"><TextIn value={f.contact} onChange={v => set('contact', v)} options={uniq([...mine.map(h => h.contact), ...history.map(h => h.contact)])} /></Lab>
    <div className="sm:col-span-2"><Lab t="Punto de encuentro / dirección"><TextIn value={f.meet} onChange={v => set('meet', v)} options={uniq([...mine.map(h => h.meeting_point), ...history.map(h => h.meeting_point)])} /></Lab>{pts.length > 1 && <div className="mt-2 flex flex-wrap gap-2">{pts.map(x => <button type="button" key={x} onClick={() => set('meet', x)} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-[#c6ff00]">{x}</button>)}</div>}</div>
    <div className="sm:col-span-2"><Lab t="Trabajo solicitado"><TextIn area value={f.job} onChange={v => set('job', v)} /></Lab></div>
    <Lab t="Garantía">{sel('warranty')}</Lab><Lab t="Crédito">{sel('credit')}</Lab>
    <div className="sm:col-span-2"><Lab t="Prioridad"><select className={inp} value={f.pri} onChange={e => setF({ ...f, pri: e.target.value })}>{[1, 2, 3].map(n => <option key={n} value={n} className="bg-[#111a2a]">{n} · {PRIL[n]}</option>)}</select></Lab></div>
    {assigned && <><Lab t="Llegada al cliente (estimada, opcional)"><input type="date" className={inp} value={f.visit} onChange={e => setF({ ...f, visit: e.target.value })} /></Lab><label className="flex items-center gap-2 pt-6 text-sm text-slate-300"><input type="checkbox" className="size-5" checked={f.vc} disabled={!f.visit} onChange={e => setF({ ...f, vc: e.target.checked })} />Fecha confirmada por el técnico</label><label className="flex items-center gap-2 pt-6 text-sm text-slate-300"><input type="checkbox" className="size-5" checked={f.done} onChange={e => setF({ ...f, done: e.target.checked })} />Visita hecha</label>
      </>}
    <Lab t="Estado de pago"><select className={inp} value={f.pay} onChange={e => { const v = e.target.value as '' | 'pendiente' | 'pagado'; setF({ ...f, pay: v, paid: v === 'pagado' ? f.paid || today() : '' }) }}><option value="" className="bg-[#111a2a]">Sin cobro</option><option value="pendiente" className="bg-[#111a2a]">Pendiente de pago</option><option value="pagado" className="bg-[#111a2a]">Pagado</option></select></Lab><Lab t="Monto (Bs)"><input type="number" inputMode="decimal" className={inp + (f.pay === 'pagado' && f.pm === 'saldo' ? ' font-bold text-[#c6ff00]' : '')} value={f.pay === 'pagado' && f.pm === 'saldo' ? '' : f.amount} disabled={f.pay === 'pagado' && f.pm === 'saldo'} placeholder={f.pay === 'pagado' && f.pm === 'saldo' ? 'SALDO A FAVOR' : ''} onChange={e => setF({ ...f, amount: e.target.value })} /></Lab>{f.pay === 'pagado' && <Lab t="Forma de pago"><select className={inp} value={f.pm} onChange={e => setF({ ...f, pm: e.target.value, amount: e.target.value === 'saldo' ? '' : f.amount })}><option value="" className="bg-[#111a2a]">Efectivo o transferencia</option><option value="saldo" className="bg-[#111a2a]">Saldo a favor</option></select></Lab>}
    {f.pay === 'pagado' && <Lab t="Fecha de pago"><input type="date" className={inp} value={f.paid} onChange={e => setF({ ...f, paid: e.target.value })} /></Lab>}
    {err && <p className="text-xs text-red-300 sm:col-span-2">{err}</p>}
    <div className="flex items-center justify-end gap-2 sm:col-span-2">{q && isAdmin && <button onClick={del} className="mr-auto rounded-xl border border-red-500/30 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10"><Trash2 className="mr-1 inline size-3.5" />Eliminar</button>}<button onClick={onClose} className="px-3 text-xs text-slate-400">Cancelar</button><button onClick={save} disabled={saving} className="rounded-xl px-4 py-2.5 text-xs font-bold text-[#0b0f17] disabled:opacity-50" style={{ background: GREEN }}>{saving ? 'Guardando…' : 'Guardar'}</button></div></div></Modal>
}

export function RouteSheet({ r, techs, veh, visits, onBack }: { r: Route; techs: Tech[]; veh?: Veh; visits: Req[]; onBack: () => void }) {
  const nm = (id?: string | null) => techs.find(t => t.id === id)?.name ?? '—'
  const cell = 'border border-gray-500 px-1.5 py-1 align-top'
  const fmtS = (d?: string | null) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : '-'
  const inner = useRef<HTMLDivElement>(null)
  useEffect(() => { const t = document.title; document.title = `Ruta ${r.number} - CIAGRO SA`; return () => { document.title = t } }, [r.number])
  const rows = [...visits].sort(byOrder)
  // Ajusta el contenido para que siempre entre en UNA sola hoja (si hay muchas visitas o textos largos, lo reduce un poco)
  const fit = useCallback(() => {
    const el = inner.current
    if (!el) return
    el.style.zoom = '1'
    const avail = (195 * 96) / 25.4, h = el.scrollHeight
    el.style.zoom = h > avail ? String(Math.max(0.4, avail / h)) : '1'
  }, [])
  useEffect(() => {
    fit(); const t = setTimeout(fit, 300)
    window.addEventListener('beforeprint', fit)
    return () => { clearTimeout(t); window.removeEventListener('beforeprint', fit) }
  }, [fit, r, visits])
  return <div><style>{'.rs-table td,.rs-table th{overflow-wrap:anywhere;word-break:break-word}@media print{@page{size:landscape;margin:0}.print-root{padding:0!important}.print-root>div{padding:0!important;max-width:none!important;margin:0!important}.shell-body{padding:0!important;max-width:none!important}.rs-outer{overflow:visible!important;padding:0!important;background:#fff!important;border-radius:0!important}.rs-paper{margin:0 auto!important}.rs-table td,.rs-table th{word-break:break-word}.keep-bg{background:var(--bg)!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}'}</style>
    <div className="no-print mb-4 flex items-center gap-2"><button onClick={onBack} className="mr-auto flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft className="size-4" />Volver</button><button onClick={() => window.print()} className="flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}><Printer className="size-4" />Imprimir / PDF</button></div>
    <div className="rs-outer overflow-x-auto rounded-lg bg-[#1a2130] p-3">
      <div className="rs-paper mx-auto overflow-hidden bg-white text-black" style={{ width: '279mm', height: '209mm', padding: '7mm 9mm', boxSizing: 'border-box' }}>
        <div ref={inner} style={{ width: '261mm', margin: '0 auto', fontSize: 13 }}>
          <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-end gap-4 border-b-2 border-black pb-2"><p className="text-lg font-bold tracking-[0.1em]">CIAGRO SA</p><h1 className="whitespace-nowrap text-lg font-bold uppercase">Ruta de trabajo</h1><p className="whitespace-nowrap text-right text-sm">Semana <b>{r.week}</b> · Año <b>{r.year}</b> · Nº <b>{r.number}</b></p></div>
          <div className="grid grid-cols-2 gap-x-8">{[['Técnico asignado', nm(r.tech_id)], ['Salida (fecha / hora)', `${fmtD(r.depart_date)} ${r.depart_time ? r.depart_time.slice(0, 5) : ''}`], ['Técnico de apoyo', r.support.length ? r.support.map(nm).join(' - ') : '-'], ['Retorno estimado', fmtD(r.return_date)], ['Vehículo (placa)', veh ? `${veh.plate} · ${veh.name}` : r.transport ? r.transport.toUpperCase() : '—'], ['Efectivo asignado (Bs)', r.cash.toLocaleString('es-BO')], ['Responsable de la camioneta', veh?.driver || '—'], ['Días laborales', String(r.work_days ?? '-')]].map(([x, y]) => <div key={x} className="flex gap-2 border-b border-gray-300 py-1"><span className="w-52 shrink-0 font-semibold">{x}</span><span>{y}</span></div>)}</div>
          <p className="mb-1 mt-2 text-xs">Prioridad: 1 = Alta / 2 = Normal / 3 = Baja</p>
          <table className="rs-table w-full border-collapse" style={{ tableLayout: 'fixed', fontSize: 11 }}><colgroup>{[2.5, 7.5, 5.5, 6, 5.5, 6.5, 4.5, 8, 7.5, 11.5, 6.3, 5.7, 4, 6, 6.5, 6.5].map((w, i) => <col key={i} style={{ width: w + '%' }} />)}</colgroup><thead><tr className="bg-gray-200">{['Nº', 'Cliente', 'Marca', 'Máquina', 'Modelo', 'F. llamada', 'Zona', 'Contacto', 'Punto de encuentro', 'Trabajo solicitado', 'Garantía', 'Crédito', 'Prior.', 'Monto Bs', 'F. pago', 'F. visita'].map(h => <th key={h} className={cell + ' text-left'}>{h}</th>)}</tr></thead>
            <tbody>{Array.from({ length: Math.max(5, rows.length) }, (_, i) => { const v = rows[i]; return <tr key={i} style={{ height: '8.5mm' }}><td className={cell}>{i + 1}</td>{v ? <><td className={cell}>{v.client}</td><td className={cell}>{v.brand}</td><td className={cell}>{v.machine}</td><td className={cell}>{v.model}</td><td className={cell + ' whitespace-nowrap'}>{fmtS(v.call_date)}</td><td className={cell}>{v.zone}</td><td className={cell}>{v.contact}</td><td className={cell}>{v.meeting_point}</td><td className={cell + ' whitespace-pre-wrap'}>{v.job}</td><td className={cell}>{v.warranty ? 'SI' : 'NO'}</td><td className={cell}>{v.credit ? 'SI' : 'NO'}</td><td className={cell + ' keep-bg text-center font-bold'} style={{ '--bg': PRI[v.priority], background: PRI[v.priority] } as React.CSSProperties}>{v.priority}</td><td className={cell}>{v.pay_status === 'pagado' && v.pay_method === 'saldo' ? 'SALDO A FAVOR' : v.amount != null && v.pay_status !== 'pendiente' ? v.amount.toLocaleString('es-BO') : '-'}</td><td className={cell + ' whitespace-nowrap'}>{fmtS(v.paid_date)}</td><td className={cell + ' whitespace-nowrap'}>{fmtS(v.visit_date)}</td></> : Array.from({ length: 15 }, (_, k) => <td key={k} className={cell}>&nbsp;</td>)}</tr> })}</tbody></table>
          {r.notes && <p className="mt-2"><b>Observaciones:</b> {r.notes}</p>}
          <div className="mt-10 grid gap-8 text-center" style={{ gridTemplateColumns: `repeat(${FIRMAS.length}, minmax(0, 1fr))` }}>{FIRMAS.map(([n, c]) => <div key={n} className="border-t border-black pt-1"><b>{n}</b><br /><span className="text-xs">{c || '\u00a0'}</span></div>)}</div>
        </div>
      </div>
    </div></div>
}

// Datos de las rutas en el formato de la planilla (todo en mayúsculas, como la hoja original)
function toHojaRoutes(rs: Route[], techs: Tech[], vehs: Veh[], reqs: Req[]): HRoute[] {
  const U = (x?: string | null) => (x ?? '').toUpperCase(), nm = (id?: string | null) => U(techs.find(t => t.id === id)?.name)
  return [...rs].sort((x, y) => x.number - y.number).map(r => ({
    week: r.week, year: r.year, number: r.number, tech: nm(r.tech_id), support: r.support.map(nm).join(' - '), plate: vehs.find(v => v.id === r.vehicle_id)?.plate ?? (r.transport ? r.transport.toUpperCase() : ''),
    departDate: r.depart_date, departTime: r.depart_time, returnDate: r.return_date, cash: r.cash, workDays: r.work_days,
    visits: reqs.filter(q => q.route_id === r.id && q.status !== 'cancelada').sort(byOrder).map(q => ({ client: U(q.client), brand: U(q.brand), machine: U(q.machine), model: U(q.model), callDate: q.call_date, zone: U(q.zone), contact: U(q.contact), meet: U(q.meeting_point), job: U(q.job), warranty: q.warranty, credit: q.credit, priority: q.priority, amount: q.pay_status === 'pendiente' ? null : q.amount, amountText: q.pay_status === 'pagado' && q.pay_method === 'saldo' ? 'SALDO A FAVOR' : undefined, paidDate: q.paid_date, visitDate: q.visit_date })),
  }))
}
function download(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click() }

export default function Rutas({ isAdmin, who }: { isAdmin: boolean; who: string }) {
  const [techs, setTechs] = useState<Tech[]>([])
  const [vehs, setVehs] = useState<Veh[]>([])
  const [routes, setRoutes] = useState<Route[]>([])
  const [reqs, setReqs] = useState<Req[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [catalog, setCatalog] = useState<CatItem[]>([])
  const [shops, setShops] = useState<string[]>([])
  const [reds, setReds] = useState<string[]>([])
  const [tab, setTab] = useState<'semana' | 'rutas' | 'solicitudes' | 'tecnicos'>('semana')
  const [scr, setScr] = useState<'main' | 'detail' | 'sheet' | 'rform'>('main')
  const [rid, setRid] = useState<string | null>(null)
  const [tm, setTm] = useState<Tech | 'new' | null>(null)
  const [rq, setRq] = useState<{ q: Req | null; route: Route | null } | null>(null)
  const [rfilter, setRfilter] = useState<'abiertas' | 'cerradas' | 'todas'>('abiertas')
  const [qfilter, setQfilter] = useState<'pendiente' | 'cobrar' | 'todas'>('pendiente')
  const [qs, setQs] = useState('')
  const [cq, setCq] = useState('')
  const [rec, setRec] = useState(false)
  const [off, setOff] = useState(0)
  const [hist, setHist] = useState<Change[]>([])
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [a, b, c, d, e, f, g, h] = await Promise.all([
      supabase.from('rt_technicians').select('*').order('name'),
      supabase.from('insp_vehicles').select('id,name,plate,driver,area,odometer,km_next').order('plate'),
      supabase.from('rt_routes').select('*').order('number', { ascending: false }),
      supabase.from('rt_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('insp_workshop').select('vehicle_id').is('exit_date', null),
      supabase.from('insp_observations').select('vehicle_id').eq('done', false).eq('priority', 'A'),
      supabase.from('rt_clients').select('*').order('name'),
      supabase.from('rt_catalog').select('*').order('name'),
    ])
    const er = a.error || b.error || c.error || d.error
    if (er) return setErr(er.message)
    setTechs((a.data ?? []) as Tech[])
    setVehs((b.data ?? []).map(r => ({ ...r, odometer: +r.odometer, km_next: r.km_next == null ? null : +r.km_next })) as Veh[])
    setRoutes((c.data ?? []).map(r => ({ ...r, cash: +(r.cash ?? 0), support: r.support ?? [] })) as Route[])
    setReqs((d.data ?? []).map(r => ({ ...r, amount: r.amount == null ? null : +r.amount })) as Req[])
    setClients(g.error ? [] : ((g.data ?? []) as Client[]))
    setCatalog(h.error ? [] : ((h.data ?? []) as CatItem[]))
    setShops((e.data ?? []).map(r => r.vehicle_id)); setReds((f.data ?? []).map(r => r.vehicle_id)); setErr('')
  }, [])
  useEffect(() => { load() }, [load])
  const [deep, setDeep] = useState<string | null>(null)
  useEffect(() => { setDeep(new URLSearchParams(window.location.search).get('ruta')) }, [])
  useEffect(() => { if (deep && routes.some(r => r.id === deep)) { setRid(deep); setScr('detail'); setDeep(null) } }, [deep, routes])
  useEffect(() => { if (rid && scr === 'detail') supabase.from('rt_changes').select('id,who,what,at').eq('route_id', rid).order('at', { ascending: false }).then(({ data }) => setHist((data ?? []) as Change[])) }, [rid, scr, routes, reqs])

  const tName = (id?: string | null) => techs.find(t => t.id === id)?.name ?? '—'
  const vOf = (id?: string | null) => vehs.find(v => v.id === id)
  const route = routes.find(r => r.id === rid) ?? null
  const log = (id: string, what: string) => supabase.from('rt_changes').insert({ route_id: id, who, what })
  const open = (id: string) => { setRid(id); setScr('detail') }
  const dupes = (() => { const m = new Map<string, Route[]>(); routes.forEach(r => { const k = [r.tech_id, r.depart_date, r.vehicle_id ?? r.transport ?? '', r.return_date, r.cash, r.support.join()].join('|'); m.set(k, [...(m.get(k) ?? []), r]) }); return [...m.values()].filter(g => g.length > 1) })()

  function techState(t: Tech, d = today()) {
    if (!t.active) return { l: 'Inactivo', c: '#64748b' }
    if (t.off_from && t.off_to && d >= t.off_from && d <= t.off_to) return { l: t.off_reason || 'No disponible', c: VIOLET }
    const act = routes.filter(r => r.status === 'confirmada' && [r.tech_id, ...r.support].includes(t.id))
    if (act.some(r => r.depart_date <= d && d <= end(r))) return { l: 'Ocupado', c: RED }
    if (act.some(r => r.depart_date > d)) return { l: 'Asignado', c: AMBER }
    return { l: 'Disponible', c: GREEN }
  }
  function vehState(v: Veh, d = today()) {
    if (shops.includes(v.id)) return { l: 'En taller', c: AMBER }
    const act = routes.filter(r => r.status === 'confirmada' && r.vehicle_id === v.id)
    if (act.some(r => r.depart_date <= d && d <= end(r))) return { l: 'En ruta', c: RED }
    if (act.some(r => r.depart_date > d)) return { l: 'Asignada', c: AMBER }
    return { l: 'Disponible', c: GREEN }
  }
  function warn(r: Draft, selfId: string | null) {
    const w: string[] = []
    const busy = routes.filter(x => x.id !== selfId && x.status !== 'cerrada' && overlap(r, x))
    for (const id of [r.tech_id, ...r.support].filter(Boolean) as string[]) {
      const t = techs.find(x => x.id === id); if (!t) continue
      if (t.off_from && t.off_to && t.off_from <= end(r) && r.depart_date <= t.off_to) w.push(`${t.name} tiene ${(t.off_reason || 'no disponible').toLowerCase()} del ${fmtD(t.off_from)} al ${fmtD(t.off_to)}.`)
      const o = busy.find(x => [x.tech_id, ...x.support].includes(id)); if (o) w.push(`${t.name} ya está en la ruta ${o.number} (${fmtD(o.depart_date)} al ${fmtD(end(o))}).`)
    }
    const v = vOf(r.vehicle_id)
    if (v) {
      const o = busy.find(x => x.vehicle_id === v.id); if (o) w.push(`La camioneta ${v.plate} ya está en la ruta ${o.number}.`)
      if (shops.includes(v.id)) w.push(`La camioneta ${v.plate} está en taller.`)
      const n = reds.filter(x => x === v.id).length; if (n) w.push(`${v.plate} tiene ${n} pendiente${n === 1 ? '' : 's'} en rojo (prioridad alta).`)
      if (v.km_next != null && v.km_next - v.odometer <= 1000) w.push(`${v.plate}: mantenimiento próximo (${(v.km_next - v.odometer).toLocaleString('es-BO')} km).`)
    }
    return w
  }


  async function setStatus(r: Route, st: Route['status'], what: string) {
    if (st === 'cerrada') {
      // Una ruta cerrada es un documento: sus visitas NUNCA se sacan de la ruta
      const open = reqs.filter(q => q.route_id === r.id && q.status === 'asignada')
      if (open.length) {
        if (confirm(`Hay ${open.length} visita(s) sin marcar como hechas.\n\nAceptar = se realizaron todas: se marcan como hechas y se cierra la ruta.\nCancelar = ver otra opción.`)) {
          const { error } = await supabase.from('rt_requests').update({ status: 'hecha' }).eq('route_id', r.id).eq('status', 'asignada')
          if (error) return alert(error.message)
        } else if (!confirm(`¿Cerrar la ruta dejando ${open.length} visita(s) como NO REALIZADAS?\n\nQuedan guardadas dentro de la ruta (la hoja y el Excel salen completos) y las puedes reprogramar después.`)) return
      } else if (!confirm('¿Cerrar la ruta?')) return
    }
    const { error } = await supabase.from('rt_routes').update({ status: st }).eq('id', r.id)
    if (error) return alert(error.message)
    await log(r.id, what); load()
  }
  async function reprogram(r: Route, q: Req) {
    if (!confirm(`¿Reprogramar la visita de ${q.client}?\n\nSe crea una solicitud pendiente nueva para otra ruta. Esta queda guardada en la ruta ${r.number} como no realizada.`)) return
    const { error } = await supabase.from('rt_requests').insert({ client: q.client, brand: q.brand, machine: q.machine, model: q.model, call_date: q.call_date, zone: q.zone, contact: q.contact, meeting_point: q.meeting_point, job: q.job, warranty: q.warranty, credit: q.credit, priority: q.priority, status: 'pendiente' })
    if (error) return alert(error.message)
    await log(r.id, `Reprogramó la visita: ${q.client}`); load()
  }
  async function delRoute(r: Route) {
    if (!confirm(`¿Eliminar la ruta ${r.number}? Las visitas asignadas vuelven a pendientes.`)) return
    await supabase.from('rt_requests').update({ route_id: null, status: 'pendiente', visit_date: null, pos: 0 }).eq('route_id', r.id).in('status', ['asignada'])
    const { error } = await supabase.from('rt_routes').delete().eq('id', r.id)
    if (error) return alert(error.message)
    setScr('main'); setRid(null); load()
  }
  async function attach(r: Route, q: Req, date: string) {
    const { error } = await supabase.from('rt_requests').update({ route_id: r.id, status: 'asignada', visit_date: date || null, visit_confirmed: false, pos: 0 }).eq('id', q.id)
    if (error) return alert(error.message)
    await log(r.id, `Agregó la visita: ${q.client}`); load()
  }
  async function delReq(q: Req) {
    if (!confirm(`¿Eliminar la solicitud de ${q.client}? No se puede deshacer.`)) return
    const { data, error } = await supabase.from('rt_requests').delete().eq('id', q.id).select('id')
    if (error) return alert(error.message)
    if (!data?.length) return alert('No se pudo eliminar: solo el administrador puede hacerlo.')
    load()
  }
  async function markPaid(q: Req) {
    if (q.amount == null) return setRq({ q, route: routes.find(r => r.id === q.route_id) ?? null })
    const { error } = await supabase.from('rt_requests').update({ pay_status: 'pagado', paid_date: today() }).eq('id', q.id)
    error ? alert(error.message) : load()
  }
  async function move(r: Route, q: Req, dir: -1 | 1) {
    const list = reqs.filter(x => x.route_id === r.id).sort(byOrder)
    const i = list.findIndex(x => x.id === q.id), j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    const res = await Promise.all(list.map((x, k) => (x.pos ?? 0) === k + 1 ? null : supabase.from('rt_requests').update({ pos: k + 1 }).eq('id', x.id)))
    const bad = res.find(x => x?.error)
    if (bad?.error) return alert(bad.error.message)
    await log(r.id, 'Cambió el orden de las visitas'); load()
  }
  async function autoOrder(r: Route) {
    const { error } = await supabase.from('rt_requests').update({ pos: 0 }).eq('route_id', r.id)
    if (error) return alert(error.message)
    await log(r.id, 'Ordenó las visitas por prioridad'); load()
  }
  async function setPriority(r: Route, q: Req, n: number) {
    if (q.priority === n) return
    const { error } = await supabase.from('rt_requests').update({ priority: n }).eq('id', q.id)
    if (error) return alert(error.message)
    await log(r.id, `Cambió la prioridad de ${q.client} a ${n}`); load()
  }
  async function detach(r: Route, q: Req) {
    if (!confirm(`¿Quitar "${q.client}" de la ruta? Vuelve a pendientes.`)) return
    const { error } = await supabase.from('rt_requests').update({ route_id: null, status: 'pendiente', visit_date: null, pos: 0 }).eq('id', q.id)
    if (error) return alert(error.message)
    await log(r.id, `Quitó la visita: ${q.client}`); load()
  }
  async function toggleDone(r: Route, q: Req) {
    const { error } = await supabase.from('rt_requests').update(q.status === 'hecha' ? { status: 'asignada' } : { status: 'hecha', visit_confirmed: true, visit_date: q.visit_date ?? today() }).eq('id', q.id)
    if (error) return alert(error.message)
    await log(r.id, `${q.status === 'hecha' ? 'Desmarcó' : 'Marcó como hecha'} la visita: ${q.client}`); load()
  }

  const modals = <>{tm && <TechForm t={tm === 'new' ? null : tm} onClose={() => setTm(null)} onDone={load} />}{rq && <ReqForm q={rq.q} route={rq.route} history={reqs} clients={clients} catalog={catalog} isAdmin={isAdmin} who={who} onClose={() => setRq(null)} onDone={w => { if (rq.route && w) log(rq.route.id, w); load() }} />}</>

  const ctx: Ctx = { techs, vehs, routes, who, techState, vehState, warn, tName, vOf, log, load, open, back: () => setScr('main') }
  if (scr === 'rform') return <RouteForm r={route && rid ? route : null} c={ctx} />
  if (scr === 'sheet' && route) return <RouteSheet r={route} techs={techs} veh={vOf(route.vehicle_id)} visits={reqs.filter(q => q.route_id === route.id && q.status !== 'cancelada')} onBack={() => setScr('detail')} />
  if (scr === 'detail' && route) {
    const visits = reqs.filter(q => q.route_id === route.id).sort(byOrder)
    const pend = reqs.filter(q => q.status === 'pendiente')
    // Visitas que el historial de ESTA ruta dice que se agregaron, y que hoy están sueltas en pendientes
    const net: Record<string, number> = {}
    hist.forEach(h => { const a = h.what.match(/^Agregó la visita: (.+)$/), b = h.what.match(/^Quitó la visita: (.+)$/); if (a) net[norm(a[1].trim())] = (net[norm(a[1].trim())] ?? 0) + 1; if (b) net[norm(b[1].trim())] = (net[norm(b[1].trim())] ?? 0) - 1 })
    const here: Record<string, number> = {}
    visits.forEach(v => { here[norm(v.client.trim())] = (here[norm(v.client.trim())] ?? 0) + 1 })
    const cands = Object.entries(net).flatMap(([k, n]) => { const missing = n - (here[k] ?? 0); if (missing <= 0) return []; const found = pend.filter(x => norm(x.client.trim()) === k); return found.map(q => ({ q, pre: found.length <= missing })) })
    const st = { borrador: ['Borrador', '#94a3b8'], confirmada: ['Confirmada', GREEN], cerrada: ['Cerrada', '#64748b'] }[route.status]
    return <div className="no-print mx-auto max-w-3xl">
      <button onClick={() => { setScr('main'); setRid(null) }} className="mb-4 flex items-center gap-2 text-xs text-slate-500 hover:text-white"><ArrowLeft className="size-4" />Volver</button>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Semana {route.week} · {route.year}</p><h2 className="mt-1 text-2xl font-semibold text-white">Ruta {route.number}</h2></div><Chip c={st[1]} t={st[0]} /></div>
      <div className="frost-card mt-4 grid gap-x-6 gap-y-2 p-5 text-sm sm:grid-cols-2">{[['Técnico', tName(route.tech_id)], ['Apoyo', route.support.map(tName).join(', ') || '—'], ['Camioneta', vOf(route.vehicle_id) ? `${vOf(route.vehicle_id)!.plate} · ${vOf(route.vehicle_id)!.name}` : route.transport || '—'], ['Salida', `${fmtD(route.depart_date)} ${route.depart_time?.slice(0, 5) ?? ''}`], ['Retorno', fmtD(route.return_date)], ['Efectivo', `${route.cash.toLocaleString('es-BO')} Bs`], ['Días laborales', String(route.work_days ?? '—')]].map(([a, b]) => <p key={a}><span className="text-slate-500">{a}: </span><span className="text-white">{b}</span></p>)}</div>
      {route.status !== 'cerrada' && <div className="mt-3"><Warn list={warn(route, route.id)} /></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {route.status === 'borrador' && <button onClick={() => setStatus(route, 'confirmada', 'Confirmó la ruta')} className="h-10 rounded-xl px-4 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}>Confirmar ruta</button>}
        {route.status === 'confirmada' && <><button onClick={() => setStatus(route, 'cerrada', 'Cerró la ruta')} className="h-10 rounded-xl px-4 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}>Cerrar ruta (volvió)</button><button onClick={() => setStatus(route, 'borrador', 'Volvió la ruta a borrador')} className={btn}>Volver a borrador</button></>}
        {route.status === 'cerrada' && isAdmin && <button onClick={() => setStatus(route, 'confirmada', 'Reabrió la ruta')} className={btn}>Reabrir</button>}
        {route.status !== 'cerrada' && <button onClick={() => setScr('rform')} className={btn}><Pencil className="mr-1 inline size-3.5" />Editar</button>}
        <button onClick={() => setScr('sheet')} className={btn}><Printer className="mr-1 inline size-3.5" />Ver hoja / imprimir</button>
        <button onClick={() => download(`HOJA DE RUTA - ${route.number}.xlsx`, buildHojaXlsx(toHojaRoutes([route], techs, vehs, reqs)))} className={btn}>Descargar en Excel</button>
        <button onClick={async () => { const { error } = await supabase.from('rt_print_jobs').insert({ route_id: route.id, requested_by_name: who }); alert(error ? error.message : 'Enviada a la impresora de la oficina. Sale en unos segundos si la computadora de impresión está encendida.') }} className={btn}>Enviar a la impresora de la oficina</button>
        {isAdmin && <button onClick={() => delRoute(route)} className="h-9 rounded-lg border border-red-500/30 px-3 text-xs text-red-300"><Trash2 className="mr-1 inline size-3.5" />Eliminar</button>}
      </div>
      {cands.length > 0 && <button onClick={() => setRec(true)} className="mt-6 w-full rounded-xl border border-[#c6ff00]/40 bg-[#c6ff00]/10 px-4 py-3 text-left text-xs text-[#c6ff00]">Se encontraron {cands.length} visita{cands.length === 1 ? '' : 's'} de esta ruta que hoy están en Solicitudes pendientes. Toca aquí para devolverlas a la ruta →</button>}
      {rec && cands.length > 0 && <RecoverModal route={route} cands={cands} onClose={() => setRec(false)} onDone={async chosen => { await supabase.from('rt_changes').insert(chosen.map(q => ({ route_id: route.id, who, what: `Recuperó la visita: ${q.client}` }))); load() }} />}
      <div className="mt-8 flex items-center justify-between"><h3 className="text-lg font-semibold text-white">Visitas ({visits.length})</h3><div className="flex items-center gap-4">{route.status !== 'cerrada' && visits.some(q => (q.pos ?? 0) > 0) && <button onClick={() => autoOrder(route)} className="text-xs text-slate-400 underline hover:text-white">Ordenar por prioridad</button>}{route.status !== 'cerrada' && <button onClick={() => setRq({ q: null, route })} className="flex items-center gap-1.5 text-xs text-[#c6ff00]"><Plus className="size-4" />Nueva visita</button>}</div></div>
      {visits.length > 1 && <p className="mt-1 text-[11px] text-slate-500">Así saldrán en la hoja: primero la prioridad 1. Usa ▲ ▼ para cambiar el orden o toca 1, 2, 3 para cambiar la prioridad.</p>}
      <div className="mt-3 flex flex-col gap-2">{visits.map((q, qi) => <div key={q.id} className="frost-card flex gap-3 overflow-hidden"><div className="w-2.5 shrink-0" style={{ background: PRI[q.priority] }} /><div className="min-w-0 flex-1 py-3 pr-3"><p className="text-sm text-white">{q.client} <span className="text-slate-500">· {[q.brand, q.machine, q.model].filter(Boolean).join(' ')}</span></p><p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">{q.job}</p><p className="mt-1 text-[11px] text-slate-500"><ArrivalEdit q={q} onSaved={m => { log(route.id, m); load() }} /> · {q.zone}{q.meeting_point && ` · ${q.meeting_point}`}{q.contact && ` · ${q.contact}`}</p><div className="mt-2 flex flex-wrap items-center gap-2">{route.status !== 'cerrada' && <span className="flex items-center gap-1 text-[11px] text-slate-500">Prioridad{[1, 2, 3].map(n => <button key={n} onClick={() => setPriority(route, q, n)} aria-label={`Prioridad ${n}`} className="size-6 rounded-md border text-[11px] font-bold" style={q.priority === n ? { background: PRI[n], borderColor: PRI[n], color: n === 2 ? '#000' : '#fff' } : { borderColor: 'rgba(255,255,255,.15)', color: '#94a3b8' }}>{n}</button>)}</span>}{q.warranty && <Chip c={AMBER} t="Garantía" />}{q.credit && <Chip c={VIOLET} t="Crédito" />}{q.status === 'hecha' && <Chip c={GREEN} t="Hecha" />}{route.status === 'cerrada' && q.status === 'asignada' && <Chip c={RED} t="No realizada" />}{payChip(q)}{q.amount != null && <Chip c="#00d2ff" t={`${q.amount.toLocaleString('es-BO')} Bs`} />}{q.pay_status === 'pendiente' && <button onClick={() => markPaid(q)} className="ml-auto rounded-lg border border-[#c6ff00]/40 px-2.5 py-1 text-[11px] font-semibold text-[#c6ff00] hover:bg-[#c6ff00]/10">Marcar pagado</button>}</div></div>
        {route.status === 'cerrada' && q.status === 'asignada' && <div className="flex shrink-0 flex-col justify-center p-3"><button onClick={() => reprogram(route, q)} className={btn}>Reprogramar</button></div>}
        {route.status !== 'cerrada' && visits.length > 1 && <div className="flex shrink-0 flex-col justify-center gap-1.5 py-3"><button onClick={() => move(route, q, -1)} disabled={qi === 0} aria-label="Subir" className="grid size-9 place-items-center rounded-lg border border-white/15 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-25">▲</button><button onClick={() => move(route, q, 1)} disabled={qi === visits.length - 1} aria-label="Bajar" className="grid size-9 place-items-center rounded-lg border border-white/15 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-25">▼</button></div>}
        {route.status !== 'cerrada' && <div className="flex shrink-0 flex-col gap-1.5 p-3"><button onClick={() => toggleDone(route, q)} className={btn}>{q.status === 'hecha' ? 'Deshacer' : 'Hecha'}</button><button onClick={() => setRq({ q, route })} className={btn}>Editar</button><button onClick={() => detach(route, q)} className={btn}>Quitar</button></div>}</div>)}
        {!visits.length && <p className="frost-card p-6 text-center text-sm text-slate-500">Esta ruta todavía no tiene visitas.</p>}</div>
      {route.status !== 'cerrada' && pend.length > 0 && <AttachRow route={route} pend={pend} onAttach={attach} />}
      {isAdmin && <FindRequest route={route} reqs={reqs} routes={routes} who={who} onDone={load} />}
      <h3 className="mt-8 text-sm font-semibold text-white">Historial de cambios</h3>
      <div className="mt-2 divide-y divide-white/[0.06] rounded-xl border border-white/[0.07] text-xs text-slate-300">{hist.map(h => <p key={h.id} className="p-3"><span className="text-slate-500">{new Date(h.at).toLocaleString('es-BO')} · {h.who}</span><br />{h.what}</p>)}{!hist.length && <p className="p-3 text-slate-600">Sin cambios registrados.</p>}</div>
      {modals}
    </div>
  }

  const days = Array.from({ length: 7 }, (_, i) => { const b = new Date(today() + 'T00:00:00'); b.setDate(b.getDate() - ((b.getDay() + 6) % 7) + off * 7 + i); return ymd(b) })
  const actTechs = techs.filter(t => t.active)
  const list = routes.filter(r => (rfilter === 'todas' ? true : rfilter === 'abiertas' ? r.status !== 'cerrada' : r.status === 'cerrada'))
  const cobrar = reqs.filter(q => q.pay_status === 'pendiente'), cobrarTotal = cobrar.reduce((a, q) => a + (q.amount ?? 0), 0)
  const mesAct = today().slice(0, 7), cobradoMes = reqs.filter(q => q.pay_status === 'pagado' && (q.paid_date ?? '').slice(0, 7) === mesAct).reduce((a, q) => a + (q.amount ?? 0), 0)
  const porCliente = (Object.entries(cobrar.reduce<Record<string, { n: number; t: number }>>((m, q) => { const k = q.client.trim(); m[k] = { n: (m[k]?.n ?? 0) + 1, t: (m[k]?.t ?? 0) + (q.amount ?? 0) }; return m }, {})) as [string, { n: number; t: number }][]).sort((a, b) => b[1].t - a[1].t)
  const qWords = norm(qs).split(' ').filter(Boolean)
  // Buscador por cliente: todas las visitas de ese cliente, con la ruta donde se hizo cada trabajo
  const cw = norm(cq).split(' ').filter(Boolean), searching = cw.length > 0
  const cHits = searching ? reqs.filter(q => q.status !== 'cancelada' && cw.every(w => norm(`${q.client} ${q.job} ${q.brand} ${q.machine} ${q.model} ${q.zone}`).includes(w))) : []
  const tGroups = searching ? techs.filter(t => cw.every(w => norm(t.name).includes(w))).slice(0, 6).map(t => {
    const rs = routes.filter(r => r.tech_id === t.id || r.support.includes(t.id)), dt = (q: Req) => q.visit_date ?? routes.find(r => r.id === q.route_id)?.depart_date ?? ''
    const vs = reqs.filter(q => q.status !== 'cancelada' && rs.some(r => r.id === q.route_id)).sort((a, b) => dt(b).localeCompare(dt(a)))
    return { t, rs, vs, dt }
  }).filter(g => g.rs.length) : []
  const cGroups = (() => { const m = new Map<string, Req[]>(); cHits.forEach(q => { const k = norm(q.client.trim()); m.set(k, [...(m.get(k) ?? []), q]) }); const dt = (q: Req) => q.visit_date ?? q.call_date ?? ''; return [...m.values()].map(g => g.sort((a, b) => dt(b).localeCompare(dt(a)))).sort((a, b) => dt(b[0]).localeCompare(dt(a[0]))) })()
  const ql = reqs.filter(q => (qfilter === 'todas' ? true : qfilter === 'cobrar' ? q.pay_status === 'pendiente' : q.status === 'pendiente')).filter(q => !qWords.length || qWords.every(w => norm(`${q.client} ${q.job} ${q.brand} ${q.machine} ${q.model} ${q.zone} ruta ${routes.find(x => x.id === q.route_id)?.number ?? ''}`).includes(w))).sort((a, b) => a.priority - b.priority || (a.call_date ?? '').localeCompare(b.call_date ?? ''))
  const tabBtn = (k: typeof tab, l: string) => <button key={k} onClick={() => { setCq(''); setTab(k) }} className={`whitespace-nowrap border-b-2 px-4 pb-3 text-sm font-semibold ${tab === k ? 'border-[#c6ff00] text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>{l}</button>
  return <div className="no-print">
    <div className="mb-6 flex flex-col justify-between gap-3 md:flex-row md:items-end"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#c6ff00]">Servicio técnico</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Rutas de servicio</h2></div>
      <div className="flex items-center gap-4">{isAdmin && <a href="/rutas/impresion" className="text-xs text-slate-500 underline hover:text-white">Estación de impresión</a>}<button onClick={() => { setRid(null); setScr('rform') }} className="flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}><Plus className="size-4" />Nueva ruta</button></div></div>
    {err && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">No se pudo cargar: {err}. ¿Ya ejecutaste rutas.sql en Supabase?</p>}
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-white/[0.08]">{tabBtn('semana', 'Semana')}{tabBtn('rutas', 'Rutas')}{tabBtn('solicitudes', `Solicitudes (${reqs.filter(q => q.status === 'pendiente').length})`)}{tabBtn('tecnicos', 'Técnicos')}</div>

    <div className="relative mb-4"><Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500" /><input value={cq} onChange={e => setCq(e.target.value)} placeholder="Buscar un cliente o un técnico (también trabajo o máquina) y ver sus rutas y visitas" className={inp} style={{ paddingLeft: 40, paddingRight: 40 }} />{cq && <button type="button" aria-label="Borrar búsqueda" onClick={() => setCq('')} className="absolute right-2 top-2.5 grid size-7 place-items-center rounded-full bg-white/10 text-base leading-none text-slate-200">×</button>}</div>
    {searching && <div className="mb-6">
      <p className="mb-3 text-xs text-slate-500">{cHits.length || tGroups.length ? [cHits.length ? `${cHits.length} visita${cHits.length === 1 ? '' : 's'} de ${cGroups.length} cliente${cGroups.length === 1 ? '' : 's'}` : '', tGroups.length ? `${tGroups.length} técnico${tGroups.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') : 'No se encontró ningún cliente, técnico ni trabajo con ese texto.'}</p>
      <div className="flex flex-col gap-4">{tGroups.map(g => { const hechas = g.vs.filter(q => q.status === 'hecha').length
        return <div key={g.t.id} className="frost-card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-4 py-3"><p className="text-sm font-semibold text-white">{g.t.name}</p><Chip c="#00d2ff" t="Técnico" /><Chip c="#94a3b8" t={`${g.rs.length} ruta${g.rs.length === 1 ? '' : 's'}`} /><Chip c="#94a3b8" t={`${g.vs.length} visita${g.vs.length === 1 ? '' : 's'}`} /><Chip c={GREEN} t={`${hechas} hecha${hechas === 1 ? '' : 's'}`} /></div>
          <div className="divide-y divide-white/[0.06]">{g.vs.slice(0, 30).map(q => { const r = routes.find(x => x.id === q.route_id)
            return <div key={q.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm"><div className="w-24 shrink-0 text-xs text-slate-400">{fmtD(g.dt(q))}</div>
              <div className="min-w-0 flex-1"><p className="text-slate-200"><b className="text-white">{q.client}</b> · {q.job || 'Sin detalle del trabajo'}</p><p className="mt-0.5 text-[11px] text-slate-500">{[q.brand, q.machine, q.model].filter(Boolean).join(' ')}{q.zone && ` · ${q.zone}`}{r && ` · ${r.tech_id === g.t.id ? 'Técnico' : 'Apoyo'} de la ruta`}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">{q.status === 'hecha' ? <Chip c={GREEN} t="Hecha" /> : r?.status === 'cerrada' && q.status === 'asignada' ? <Chip c={RED} t="No realizada" /> : <Chip c={AMBER} t="Programada" />}{q.warranty && <Chip c={AMBER} t="Garantía" />}{payChip(q)}</div></div>
              {r && <button onClick={() => { setCq(''); open(r.id) }} className="shrink-0 rounded-lg border border-[#c6ff00]/40 px-3 py-1.5 text-[11px] font-semibold text-[#c6ff00] hover:bg-[#c6ff00]/10">Ruta {r.number} →</button>}</div> })}</div>
          {g.vs.length > 30 && <p className="px-4 py-2 text-[11px] text-slate-500">Se muestran las 30 visitas más recientes de {g.vs.length}.</p>}
        </div> })}{cGroups.slice(0, 12).map(g => { const hechas = g.filter(q => q.status === 'hecha').length, porCobrar = g.filter(q => q.pay_status === 'pendiente').reduce((a, q) => a + (q.amount ?? 0), 0)
        return <div key={g[0].id} className="frost-card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-4 py-3"><p className="text-sm font-semibold text-white">{g[0].client}</p><Chip c="#94a3b8" t={`${g.length} visita${g.length === 1 ? '' : 's'}`} /><Chip c={GREEN} t={`${hechas} hecha${hechas === 1 ? '' : 's'}`} />{porCobrar > 0 && <Chip c={RED} t={`Por cobrar ${porCobrar.toLocaleString('es-BO')} Bs`} />}</div>
          <div className="divide-y divide-white/[0.06]">{g.slice(0, 20).map(q => { const r = routes.find(x => x.id === q.route_id), tn = techs.find(t => t.id === r?.tech_id)?.name
            return <div key={q.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm"><div className="w-24 shrink-0 text-xs text-slate-400">{fmtD(q.visit_date ?? q.call_date)}</div>
              <div className="min-w-0 flex-1"><p className="text-slate-200">{q.job || 'Sin detalle del trabajo'}</p><p className="mt-0.5 text-[11px] text-slate-500">{[q.brand, q.machine, q.model].filter(Boolean).join(' ')}{tn && ` · ${tn}`}{q.zone && ` · ${q.zone}`}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">{q.status === 'hecha' ? <Chip c={GREEN} t="Hecha" /> : r?.status === 'cerrada' && q.status === 'asignada' ? <Chip c={RED} t="No realizada" /> : q.status === 'asignada' ? <Chip c={AMBER} t="Programada" /> : <Chip c="#94a3b8" t="Pendiente (sin ruta)" />}{q.warranty && <Chip c={AMBER} t="Garantía" />}{payChip(q)}</div></div>
              {r ? <button onClick={() => { setCq(''); open(r.id) }} className="shrink-0 rounded-lg border border-[#c6ff00]/40 px-3 py-1.5 text-[11px] font-semibold text-[#c6ff00] hover:bg-[#c6ff00]/10">Ruta {r.number} →</button> : <span className="shrink-0 text-[11px] text-slate-600">Sin ruta</span>}</div> })}</div>
        </div> })}</div>
    </div>}
    {!searching && dupes.length > 0 && <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs text-amber-200"><p className="font-semibold">Posibles rutas duplicadas (mismo técnico, camioneta, fechas y efectivo)</p>{dupes.map((g, i) => <p key={i} className="mt-2 flex flex-wrap items-center gap-2">{g.map(r => <button key={r.id} onClick={() => open(r.id)} className="rounded-lg border border-amber-400/40 px-2.5 py-1 font-semibold hover:bg-amber-400/10">Ruta {r.number} · {reqs.filter(q => q.route_id === r.id).length} visita{reqs.filter(q => q.route_id === r.id).length === 1 ? '' : 's'}</button>)}</p>)}<p className="mt-2 text-amber-300/80">Ábrelas y elimina la que sobre (si tiene visitas, pásalas antes a la otra con Quitar y Agregar).</p></div>}
    {!searching && tab === 'semana' && <div>
      <div className="mb-3 flex items-center justify-between gap-2"><button onClick={() => setOff(off - 1)} className={btn}>← Anterior</button><p className="text-sm font-semibold text-white">Semana {isoWeek(days[0]).week} · {fmtD(days[0])} al {fmtD(days[6])}</p><button onClick={() => setOff(off + 1)} className={btn}>Siguiente →</button></div>
      {off !== 0 && <button onClick={() => setOff(0)} className="mb-3 text-xs text-[#c6ff00] underline">Ir a esta semana</button>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{days.map((d, i) => { const rs = routes.filter(r => r.depart_date <= d && d <= end(r)); const vs = reqs.filter(q => q.status !== 'cancelada' && q.route_id && (q.visit_date ? q.visit_date === d : routes.find(r => r.id === q.route_id)?.depart_date === d))
        return <div key={d} className={`frost-card p-4 ${d === today() ? 'border-[#c6ff00]/50' : ''}`}><p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">{DN[i]} {fmtD(d).slice(0, 5)} {d === today() && <span className="text-[#c6ff00]">· hoy</span>}</p>
          {rs.map(r => <button key={r.id} onClick={() => open(r.id)} className="mb-1.5 block w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.06]"><b className="text-white">Ruta {r.number}</b> · {tName(r.tech_id)} · <span className="font-mono">{vOf(r.vehicle_id)?.plate ?? (r.transport || '—')}</span>{r.status === 'borrador' && <span className="ml-1 text-slate-500">(borrador)</span>}</button>)}
          {vs.map(q => <p key={q.id} className="py-0.5 text-[11px] text-slate-400"><span className="mr-1 inline-block size-2 rounded-full" style={{ background: PRI[q.priority] }} />{q.client} · {q.zone}</p>)}
          {!rs.length && !vs.length && <p className="text-xs text-slate-600">Sin salidas</p>}</div> })}</div>
      <button onClick={() => { const rs = routes.filter(r => r.depart_date <= days[6] && days[0] <= end(r)); const w = isoWeek(days[0]); download(`HOJA DE RUTA - SEMANA ${w.week}.xlsx`, buildHojaXlsx(toHojaRoutes(rs, techs, vehs, reqs))) }} className={btn + ' mt-6'}>Descargar Excel de esta semana</button>
      <button onClick={() => download('HOJA DE RUTA - TODAS LAS SEMANAS.xlsx', buildHojaXlsx(toHojaRoutes(routes, techs, vehs, reqs)))} className={btn + ' mt-6 ml-2'}>Descargar todas las rutas (respaldo)</button>
      <h3 className="mt-8 text-sm font-semibold text-white">Técnicos hoy</h3><div className="mt-2 flex flex-wrap gap-2">{actTechs.map(t => { const s = techState(t); return <span key={t.id} className="rounded-full border px-3 py-1.5 text-xs" style={{ borderColor: s.c + '66', color: s.c }}>{t.name} · {s.l}</span> })}</div>
      <h3 className="mt-6 text-sm font-semibold text-white">Camionetas fuera de servicio hoy</h3><div className="mt-2 flex flex-wrap gap-2">{vehs.map(v => ({ v, s: vehState(v) })).filter(x => x.s.l !== 'Disponible').map(({ v, s }) => <span key={v.id} className="rounded-full border px-3 py-1.5 text-xs" style={{ borderColor: s.c + '66', color: s.c }}>{v.plate} · {s.l}</span>)}{!vehs.some(v => vehState(v).l !== 'Disponible') && <span className="text-xs text-slate-500">Todas disponibles.</span>}</div>
    </div>}

    {!searching && tab === 'rutas' && <div><div className="mb-3 flex gap-2">{(['abiertas', 'cerradas', 'todas'] as const).map(k => <button key={k} onClick={() => setRfilter(k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${rfilter === k ? 'border-[#c6ff00] bg-[#c6ff00]/10 text-[#c6ff00]' : 'border-white/10 text-slate-400'}`}>{k}</button>)}</div>
      <div className="flex flex-col gap-2">{list.map(r => <button key={r.id} onClick={() => open(r.id)} className="frost-card flex flex-wrap items-center gap-3 p-4 text-left hover:border-white/20"><div className="min-w-0 flex-1"><p className="text-sm text-white"><b>Ruta {r.number}</b> · {tName(r.tech_id)}{r.support.length > 0 && <span className="text-slate-500"> + {r.support.length} apoyo</span>}</p><p className="mt-1 text-[11px] text-slate-500">{vOf(r.vehicle_id)?.plate ?? (r.transport || '—')} · {fmtD(r.depart_date)} al {fmtD(r.return_date)} · Semana {r.week} · {reqs.filter(q => q.route_id === r.id).length} visitas</p></div><Chip c={r.status === 'confirmada' ? GREEN : r.status === 'borrador' ? '#94a3b8' : '#64748b'} t={r.status} /></button>)}
        {!list.length && <p className="frost-card p-8 text-center text-sm text-slate-500">No hay rutas aquí.</p>}</div></div>}

    {!searching && tab === 'solicitudes' && <div><div className="mb-3 grid grid-cols-2 gap-2"><div className="frost-card p-3"><p className="text-[11px] text-slate-400">Por cobrar</p><p className="text-xl font-medium" style={{ color: RED }}>{cobrarTotal.toLocaleString('es-BO')} Bs</p><p className="text-[11px] text-slate-500">{cobrar.length} visita{cobrar.length === 1 ? '' : 's'}</p></div><div className="frost-card p-3"><p className="text-[11px] text-slate-400">Cobrado este mes</p><p className="text-xl font-medium" style={{ color: GREEN }}>{cobradoMes.toLocaleString('es-BO')} Bs</p></div></div><div className="mb-3 flex items-center justify-between gap-2"><div className="flex flex-wrap gap-2">{(['pendiente', 'cobrar', 'todas'] as const).map(k => <button key={k} onClick={() => setQfilter(k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${qfilter === k ? 'border-[#c6ff00] bg-[#c6ff00]/10 text-[#c6ff00]' : 'border-white/10 text-slate-400'}`}>{k === 'pendiente' ? 'Pendientes' : k === 'cobrar' ? `Por cobrar (${cobrar.length})` : 'Todas'}</button>)}</div><button onClick={() => setRq({ q: null, route: null })} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}><Plus className="size-4" />Nueva solicitud</button></div>
      <div className="relative mb-3"><Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-slate-500" /><input value={qs} onChange={e => setQs(e.target.value)} placeholder="Buscar cliente, trabajo, máquina o número de ruta… (usa Todas para ver también las asignadas y hechas)" className={inp} style={{ paddingLeft: 40 }} /></div>
      {qfilter === 'cobrar' && porCliente.length > 0 && <div className="frost-card mb-3 divide-y divide-white/[0.06]">{porCliente.map(([c, v]) => <div key={c} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><span className="text-slate-200">{c}<span className="ml-2 text-[11px] text-slate-500">{v.n} visita{v.n === 1 ? '' : 's'}</span></span><b style={{ color: RED }}>{v.t.toLocaleString('es-BO')} Bs</b></div>)}</div>}
      <div className="flex flex-col gap-2">{ql.map(q => { const days = q.call_date ? Math.max(0, Math.round((Date.parse(today()) - Date.parse(q.call_date)) / 864e5)) : null; const r = routes.find(x => x.id === q.route_id)
        return <div key={q.id} className="frost-card flex gap-3 overflow-hidden"><div className="w-2.5 shrink-0" style={{ background: PRI[q.priority] }} /><div className="min-w-0 flex-1 py-3"><p className="text-sm text-white">{q.client} <span className="text-slate-500">· {[q.brand, q.machine, q.model].filter(Boolean).join(' ')}</span></p><p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">{q.job}</p><p className="mt-1 text-[11px] text-slate-500">{q.zone}{days != null && ` · llamó hace ${days} día${days === 1 ? '' : 's'}`}{r && ` · ruta ${r.number}`} · {q.status}</p><div className="mt-2 flex flex-wrap items-center gap-2">{q.warranty && <Chip c={AMBER} t="Garantía" />}{q.credit && <Chip c={VIOLET} t="Crédito" />}{r && <Chip c="#94a3b8" t={`Ruta ${r.number}`} />}{payChip(q)}{q.amount != null && <Chip c="#00d2ff" t={`${q.amount.toLocaleString('es-BO')} Bs`} />}{q.pay_status === 'pendiente' && <button onClick={() => markPaid(q)} className="ml-auto rounded-lg border border-[#c6ff00]/40 px-2.5 py-1 text-[11px] font-semibold text-[#c6ff00] hover:bg-[#c6ff00]/10">Marcar pagado</button>}</div></div>
          <div className="flex shrink-0 flex-col gap-1.5 p-3"><button onClick={() => setRq({ q, route: null })} className={btn}>Editar</button>{isAdmin && <button onClick={() => delReq(q)} className={btn + ' !border-red-500/30 !text-red-300'}>Eliminar</button>}{q.status === 'pendiente' && <button onClick={async () => { const { error } = await supabase.from('rt_requests').update({ status: 'cancelada' }).eq('id', q.id); error ? alert(error.message) : load() }} className={btn}>Cancelar</button>}{q.status === 'cancelada' && <button onClick={async () => { const { error } = await supabase.from('rt_requests').update({ status: 'pendiente' }).eq('id', q.id); error ? alert(error.message) : load() }} className={btn}>Reactivar</button>}</div></div> })}
        {!ql.length && <p className="frost-card p-8 text-center text-sm text-slate-500">No hay solicitudes.</p>}</div></div>}

    {!searching && tab === 'tecnicos' && <div><div className="mb-3 flex justify-end"><button onClick={() => setTm('new')} className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-[#0b0f17]" style={{ background: GREEN }}><Plus className="size-4" />Agregar técnico</button></div>
      <div className="flex flex-col gap-2">{techs.map(t => { const s = techState(t); return <div key={t.id} className="frost-card flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="text-sm text-white">{t.name}</p><p className="mt-0.5 text-[11px] text-slate-500">{t.area || 'Sin área'}{t.phone && ` · ${t.phone}`}{t.off_from && ` · ausente ${fmtD(t.off_from)} al ${fmtD(t.off_to)}`}</p></div><Chip c={s.c} t={s.l} /><button onClick={() => setTm(t)} className={btn}>Editar</button></div> })}</div></div>}
    {modals}
  </div>
}

// Solo administrador: busca una solicitud en CUALQUIER estado o ruta y la mueve (o copia) a esta ruta, para que quede como constancia
function FindRequest({ route, reqs, routes, who, onDone }: { route: Route; reqs: Req[]; routes: Route[]; who: string; onDone: () => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState('')
  const words = norm(q).split(' ').filter(Boolean)
  const found = open && words.length ? reqs.filter(x => x.route_id !== route.id && words.every(w => norm(`${x.client} ${x.job} ${x.machine} ${x.model}`).includes(w))).slice(0, 8) : []
  const rn = (id: string | null) => routes.find(r => r.id === id)
  async function put(x: Req, copy: boolean) {
    const from = rn(x.route_id), st = route.status === 'cerrada' || x.status === 'hecha' ? 'hecha' : 'asignada', date = x.visit_date ?? route.depart_date
    const { error } = copy
      ? await supabase.from('rt_requests').insert({ client: x.client, brand: x.brand, machine: x.machine, model: x.model, call_date: x.call_date, zone: x.zone, contact: x.contact, meeting_point: x.meeting_point, job: x.job, warranty: x.warranty, credit: x.credit, priority: x.priority, route_id: route.id, status: st, visit_date: date, pos: 0 })
      : await supabase.from('rt_requests').update({ route_id: route.id, status: st, visit_date: date, pos: 0 }).eq('id', x.id)
    if (error) return setMsg(error.message)
    const logs = [{ route_id: route.id, who, what: `${copy ? 'Copió' : 'Movió'} aquí la visita: ${x.client}${from ? ` (de la ruta ${from.number})` : ''}` }]
    if (!copy && from) logs.push({ route_id: from.id, who, what: `Se movió la visita ${x.client} a la ruta ${route.number}` })
    await supabase.from('rt_changes').insert(logs)
    setQ(''); setOpen(false); setMsg(''); onDone()
  }
  return <div className="mt-3 rounded-xl border border-dashed border-white/15 p-4">
    <button onClick={() => setOpen(o => !o)} className="text-xs font-semibold text-slate-300 hover:text-white">{open ? '▾' : '▸'} ¿No la encuentras? Buscar en todas las solicitudes (cualquier estado o ruta)</button>
    {open && <div className="mt-3">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Escribe el cliente o parte del trabajo…" className={inp} />
      {msg && <p className="mt-2 text-xs text-red-300">{msg}</p>}
      <div className="mt-3 flex flex-col gap-2">{found.map(x => { const from = rn(x.route_id); return <div key={x.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3"><div className="min-w-0 flex-1"><p className="text-sm text-white">{x.client}</p><p className="text-[11px] text-slate-400">{x.job.slice(0, 80)} · <span className="text-slate-300">{from ? `ruta ${from.number} · ` : ''}{x.status}</span></p></div><button onClick={() => put(x, false)} className="rounded-lg border border-[#c6ff00]/40 px-3 py-1.5 text-[11px] font-semibold text-[#c6ff00] hover:bg-[#c6ff00]/10">Mover aquí</button><button onClick={() => put(x, true)} className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-white/5">Copiar aquí</button></div> })}
        {!!words.length && !found.length && <p className="text-xs text-slate-500">No se encontró nada con ese texto.</p>}</div>
      <p className="mt-3 text-[11px] text-slate-500"><b>Mover aquí</b>: la visita sale de la otra ruta y queda en esta. <b>Copiar aquí</b>: queda en las dos rutas (la copia no trae cobros, para no duplicar cuentas).</p>
    </div>}
  </div>
}

// Fecha de llegada del técnico al cliente: se puede dejar vacía, poner estimada y confirmarla cuando el técnico avise
function ArrivalEdit({ q, onSaved }: { q: Req; onSaved: (msg: string) => void }) {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState(q.visit_date ?? '')
  async function save(conf: boolean, clear = false) {
    const { error } = await supabase.from('rt_requests').update({ visit_date: clear ? null : d || null, visit_confirmed: clear || !d ? false : conf }).eq('id', q.id)
    if (error) return alert(error.message)
    setOpen(false)
    onSaved(`Llegada a ${q.client}: ${clear || !d ? 'sin fecha' : `${fmtD(d)} (${conf ? 'confirmada' : 'estimada'})`}`)
  }
  const b = 'rounded-md border border-white/15 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/5'
  if (!open) return <button type="button" onClick={() => { setD(q.visit_date ?? ''); setOpen(true) }} className="underline decoration-dotted underline-offset-2 hover:text-white" title="Cambiar la fecha de llegada">{q.visit_date ? <>Llegada {fmtD(q.visit_date)} · <span style={{ color: q.visit_confirmed ? GREEN : AMBER }}>{q.visit_confirmed ? 'confirmada' : 'estimada'}</span></> : 'Poner fecha de llegada'} ✎</button>
  return <span className="flex flex-wrap items-center gap-2"><input type="date" value={d} onChange={e => setD(e.target.value)} className="h-8 rounded-lg border border-white/10 bg-white/[0.04] px-2 text-[11px] text-slate-200 outline-none" /><button type="button" onClick={() => save(false)} className={b}>Estimada</button><button type="button" onClick={() => save(true)} className={b + ' !border-[#c6ff00]/40 !text-[#c6ff00]'}>Confirmada</button>{q.visit_date && <button type="button" onClick={() => save(false, true)} className={b}>Sin fecha</button>}<button type="button" onClick={() => setOpen(false)} className="text-[11px] text-slate-500 underline">Cancelar</button></span>
}

function AttachRow({ route, pend, onAttach }: { route: Route; pend: Req[]; onAttach: (r: Route, q: Req, date: string) => void }) {
  const [id, setId] = useState('')
  const [date, setDate] = useState('')
  const q = pend.find(x => x.id === id)
  return <div className="frost-card mt-3 grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"><Lab t="Agregar una solicitud pendiente"><select className={inp} value={id} onChange={e => setId(e.target.value)}><option value="" className="bg-[#111a2a]">Elegir…</option>{pend.map(x => <option key={x.id} value={x.id} className="bg-[#111a2a]">{['', 'ALTA', 'NORMAL', 'BAJA'][x.priority]} · {x.client} · {x.job.slice(0, 40)}</option>)}</select></Lab><Lab t="Llegada al cliente (estimada, opcional)"><input type="date" className={inp} value={date} onChange={e => setDate(e.target.value)} /></Lab><button disabled={!q} onClick={() => { if (q) { onAttach(route, q, date); setId('') } }} className="h-11 rounded-xl px-4 text-xs font-bold text-[#0b0f17] disabled:opacity-40" style={{ background: GREEN }}>Agregar</button></div>
}
