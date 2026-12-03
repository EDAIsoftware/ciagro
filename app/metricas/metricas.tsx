'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { fetchDB, type DB } from '@/lib/store'
import { fuelMetrics, routeMetrics, monthLabel, MES3, type MRoute, type MReq, type MTech, type Scope } from '@/lib/metricas'

const GREEN = '#c6ff00', AMBER = '#ff8a00', CYAN = '#00d2ff', RED = '#ff5d5d'
const bs = (n: number) => `${Math.round(n).toLocaleString('es-BO')} Bs`
const lt = (n: number) => `${Math.round(n).toLocaleString('es-BO')} L`
const num = (n: number) => Math.round(n).toLocaleString('es-BO')
const short = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)))
const nowYM = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const mlabel = (k: string) => (k.slice(5, 7) === '01' ? `${MES3[0]} ${k.slice(2, 4)}` : MES3[+k.slice(5, 7) - 1])

function Card({ title, hint, children, wide }: { title: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={`frost-card p-5 ${wide ? 'md:col-span-2' : ''}`}><h3 className="text-sm font-semibold text-white">{title}</h3>{hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}<div className="mt-4">{children}</div></div>
}

function Kpi({ label, value, sub, d, upIsBad, color }: { label: string; value: string; sub?: string; d?: number | null; upIsBad?: boolean; color: string }) {
  const up = (d ?? 0) > 0, bad = upIsBad ? up : !up
  return <div className="frost-card p-4"><p className="text-[11px] text-slate-400">{label}</p><p className="mt-1 text-2xl font-medium" style={{ color }}>{value}</p>
    {d != null && Math.abs(d) >= 1 ? <p className="mt-1 text-[11px] font-semibold" style={{ color: bad ? AMBER : GREEN }}>{up ? '▲' : '▼'} {Math.abs(Math.round(d))}% que el mes anterior</p> : <p className="mt-1 text-[11px] text-slate-500">{sub ?? ' '}</p>}</div>
}

function Bars({ data, sel, onPick, fmt, color }: { data: { k: string; label: string; v: number }[]; sel?: string; onPick?: (k: string) => void; fmt: (n: number) => string; color: string }) {
  const max = Math.max(1, ...data.map(d => d.v))
  return <div className="flex items-end gap-1">{data.map(d => <button key={d.k} type="button" onClick={() => onPick?.(d.k)} title={`${d.label}: ${fmt(d.v)}`} className="flex min-w-0 flex-1 flex-col items-center gap-1">
    <span className="h-3 text-[9px] leading-3 text-slate-400">{d.v ? short(d.v) : ''}</span>
    <span className="flex h-32 w-full items-end"><span className="w-full rounded-t-md" style={{ height: `${(d.v / max) * 100}%`, minHeight: d.v ? 3 : 0, background: color, opacity: sel && sel !== d.k ? 0.4 : 1 }} /></span>
    <span className={`w-full truncate text-center text-[10px] ${sel === d.k ? 'font-bold text-white' : 'text-slate-500'}`}>{d.label}</span></button>)}</div>
}

function HBars({ rows, fmt, color, empty }: { rows: { label: string; value: number; sub?: string }[]; fmt: (n: number) => string; color: string; empty?: string }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  if (!rows.length) return <p className="py-6 text-center text-xs text-slate-500">{empty ?? 'Sin datos en este período'}</p>
  return <div className="flex flex-col gap-3">{rows.map(r => <div key={r.label}><div className="flex items-baseline justify-between gap-3 text-xs"><span className="truncate text-slate-200">{r.label}</span><span className="shrink-0 font-semibold text-white">{fmt(r.value)}</span></div>
    <div className="mt-1 h-2 rounded-full bg-white/[0.06]"><div className="h-2 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} /></div>{r.sub && <p className="mt-0.5 text-[10px] text-slate-500">{r.sub}</p>}</div>)}</div>
}

export default function Metricas() {
  const [tab, setTab] = useState<'comb' | 'rutas'>('comb')
  const [month, setMonth] = useState(nowYM())
  const [scope, setScope] = useState<Scope>('mes')
  const [db, setDb] = useState<DB | null>(null)
  const [rt, setRt] = useState<{ routes: MRoute[]; reqs: MReq[]; techs: MTech[] } | null>(null)
  const [errF, setErrF] = useState('')
  const [errR, setErrR] = useState('')
  useEffect(() => {
    fetchDB().then(setDb).catch(e => setErrF((e as Error).message))
    Promise.all([supabase.from('rt_routes').select('id,number,tech_id,support,depart_date,cash,status'), supabase.from('rt_requests').select('*'), supabase.from('rt_technicians').select('id,name')]).then(([a, b, c]) => {
      const e = a.error || b.error || c.error
      if (e) return setErrR(e.message)
      setRt({ routes: (a.data ?? []) as MRoute[], reqs: (b.data ?? []) as MReq[], techs: (c.data ?? []) as MTech[] })
    })
  }, [])
  const f = db ? fuelMetrics(db, month) : null
  const r = rt ? routeMetrics(rt.routes, rt.reqs, rt.techs, month, scope) : null
  const scopeLabel = scope === 'mes' ? monthLabel(month) : scope === 'anio' ? `año ${month.slice(0, 4)}` : 'todo el tiempo'
  const tabBtn = (k: 'comb' | 'rutas', l: string) => <button key={k} onClick={() => setTab(k)} className={`whitespace-nowrap border-b-2 px-4 pb-3 text-sm font-semibold ${tab === k ? 'border-[#c6ff00] text-white' : 'border-transparent text-slate-500 hover:text-slate-300'}`}>{l}</button>
  return <div>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#c6ff00]">Panel</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Métricas</h2></div>
      <div className="flex items-center gap-2"><input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} className="h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs text-slate-200 outline-none" />{month !== nowYM() && <button onClick={() => setMonth(nowYM())} className="text-xs text-slate-400 underline hover:text-white">Mes actual</button>}</div></div>
    <div className="mb-6 flex gap-1 border-b border-white/[0.08]">{tabBtn('comb', 'Combustible')}{tabBtn('rutas', 'Rutas')}</div>

    {tab === 'comb' && (errF ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">No se pudo cargar el combustible: {errF}. ¿Ya ejecutaste los archivos .sql en Supabase?</p> : !f ? <p className="text-sm text-slate-500">Cargando…</p> : <div>
      <p className="mb-3 text-xs text-slate-500">{monthLabel(month)} · se compara con el mes anterior</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Gasto del mes" value={bs(f.cur.cost)} d={f.costDelta} upIsBad color={AMBER} />
        <Kpi label="Litros comprados" value={lt(f.cur.liters)} d={f.litersDelta} upIsBad color={CYAN} />
        <Kpi label="Precio promedio por litro" value={f.price ? `${f.price.toFixed(2)} Bs` : '—'} sub="gasto ÷ litros" color={GREEN} />
        <Kpi label="Salió a maquinaria y áreas" value={lt(f.cur.out)} sub="litros entregados" color={CYAN} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card wide title="Gasto de combustible por mes" hint="Últimos 12 meses. Toca una barra para ver ese mes."><Bars data={f.months.map(m => ({ k: m.k, label: mlabel(m.k), v: m.cost }))} sel={month} onPick={setMonth} fmt={bs} color={AMBER} /></Card>
        <Card title="¿En qué semana se gastó más?" hint={monthLabel(month)}><Bars data={f.weeks.map(w => ({ k: String(w.i), label: w.label.replace(/ \(.*/, ''), v: w.cost }))} fmt={bs} color={AMBER} />
          <p className="mt-4 text-xs text-slate-300">{f.topWeek ? <>La semana con más gasto fue la <b className="text-white">{f.topWeek.label}</b>: <b style={{ color: AMBER }}>{bs(f.topWeek.cost)}</b> ({lt(f.topWeek.liters)}).</> : 'Todavía no hay cargas en este mes.'}</p></Card>
        <Card title="Litros comprados por mes" hint="Últimos 12 meses"><Bars data={f.months.map(m => ({ k: m.k, label: mlabel(m.k), v: m.liters }))} sel={month} onPick={setMonth} fmt={lt} color={CYAN} /></Card>
        <Card title="Quién gastó más combustible" hint={`${monthLabel(month)} · según las facturas de carga`}><HBars rows={f.byVehicle.map(v => ({ label: v.label, value: v.cost, sub: lt(v.liters) }))} fmt={bs} color={AMBER} /></Card>
        <Card title="A dónde fue el combustible" hint={`${monthLabel(month)} · salidas por destino`}><HBars rows={f.byEquipment.map(e => ({ label: e.label, value: e.liters }))} fmt={lt} color={CYAN} /></Card>
      </div></div>)}

    {tab === 'rutas' && (errR ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">No se pudieron cargar las rutas: {errR}. ¿Ya ejecutaste los archivos .sql en Supabase?</p> : !r ? <p className="text-sm text-slate-500">Cargando…</p> : <div>
      <p className="mb-3 text-xs text-slate-500">{monthLabel(month)} · se compara con el mes anterior</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Rutas del mes" value={num(r.cur.rutas)} d={r.rutasDelta} color={GREEN} />
        <Kpi label="Visitas hechas" value={num(r.hechasMes)} sub={`de ${num(r.cur.visitas)} programadas`} color={CYAN} />
        <Kpi label="Efectivo asignado" value={bs(r.cur.cash)} d={r.cashDelta} upIsBad color={AMBER} />
        <Kpi label="Cobrado en el mes" value={bs(r.cobradoMes)} sub={`mes anterior: ${bs(r.cobradoPrev)}`} color={GREEN} />
        <Kpi label="Por cobrar (total)" value={bs(r.porCobrar)} sub="visitas con pago pendiente" color={RED} />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Card title="Efectivo asignado a rutas por mes" hint="Últimos 12 meses. Toca una barra para ver ese mes."><Bars data={r.months.map(m => ({ k: m.k, label: mlabel(m.k), v: m.cash }))} sel={month} onPick={setMonth} fmt={bs} color={AMBER} /></Card>
        <Card title="Visitas por mes" hint="Últimos 12 meses"><Bars data={r.months.map(m => ({ k: m.k, label: mlabel(m.k), v: m.visitas }))} sel={month} onPick={setMonth} fmt={num} color={GREEN} /></Card>
        <Card wide title="¿En qué semana se gastó más en rutas?" hint={monthLabel(month)}><Bars data={r.weeks.map(w => ({ k: String(w.i), label: w.label, v: w.cash }))} fmt={bs} color={AMBER} />
          <p className="mt-4 text-xs text-slate-300">{r.topWeek ? <>La semana con más efectivo asignado fue la <b className="text-white">{r.topWeek.label}</b>: <b style={{ color: AMBER }}>{bs(r.topWeek.cash)}</b> en {r.topWeek.rutas} ruta{r.topWeek.rutas === 1 ? '' : 's'}.</> : 'Todavía no hay rutas en este mes.'}</p></Card>
      </div>
      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold text-white">Clientes y técnicos</h3><p className="text-xs text-slate-500">{scopeLabel} · {num(r.scopeRutas)} rutas · {num(r.scopeVisitas)} visitas · {bs(r.scopeCash)} de efectivo</p></div>
        <div className="flex gap-2">{([['mes', 'Mes elegido'], ['anio', 'Este año'], ['todo', 'Todo']] as const).map(([k, l]) => <button key={k} onClick={() => setScope(k)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${scope === k ? 'border-[#c6ff00] bg-[#c6ff00]/10 text-[#c6ff00]' : 'border-white/10 text-slate-400 hover:text-white'}`}>{l}</button>)}</div></div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Clientes con más visitas" hint={scopeLabel}><HBars rows={r.topVisitas.map(c => ({ label: c.name, value: c.visitas }))} fmt={n => `${num(n)} visita${n === 1 ? '' : 's'}`} color={GREEN} /></Card>
        <Card title="A qué cliente se le gastó más" hint={`${scopeLabel} · el efectivo de cada ruta se reparte entre sus visitas (es un estimado)`}><HBars rows={r.topGasto.map(c => ({ label: c.name, value: c.gasto, sub: `${num(c.visitas)} visita${c.visitas === 1 ? '' : 's'}` }))} fmt={bs} color={AMBER} /></Card>
        <Card title="Clientes que más deben" hint="Visitas con pago pendiente"><HBars rows={r.topPorCobrar.map(c => ({ label: c.name, value: c.porCobrar }))} fmt={bs} color={RED} empty="No hay pagos pendientes en este período" /></Card>
        <Card title="Técnicos con más rutas" hint={scopeLabel}><HBars rows={r.topTecnicos.map(t => ({ label: t.name, value: t.rutas, sub: `${num(t.visitas)} visita${t.visitas === 1 ? '' : 's'}` }))} fmt={n => `${num(n)} ruta${n === 1 ? '' : 's'}`} color={CYAN} /></Card>
      </div></div>)}
  </div>
}
