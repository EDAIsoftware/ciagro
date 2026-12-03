// Cálculos del panel de métricas (combustible y rutas). Funciones puras: reciben datos y devuelven números listos para graficar.
import type { DB } from './store'

export type MRoute = { id: string; number: number; tech_id: string | null; support: string[]; depart_date: string; cash: number; status: string }
export type MReq = { id: string; client: string; route_id: string | null; status: string; amount: number | null; paid_date: string | null; pay_status?: string; pay_method?: string }
export type MTech = { id: string; name: string }

const ym = (d: string) => d.slice(0, 7)
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0)
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
export const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const MES3 = MES.map(m => m.slice(0, 3))
export const monthLabel = (m: string) => `${MES[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`
export const prevMonth = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString().slice(0, 7)
export const lastMonths = (m: string, n = 12) => { const out = [m]; while (out.length < n) out.unshift(prevMonth(out[0])); return out }
export const WEEK_LABELS = ['Sem 1 (1-7)', 'Sem 2 (8-14)', 'Sem 3 (15-21)', 'Sem 4 (22-fin)']
export const weekIdx = (day: number) => Math.min(3, Math.floor((day - 1) / 7))
export const delta = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null)

export function fuelMetrics(db: DB, m: string) {
  const months = lastMonths(m).map(k => { const ls = db.loads.filter(l => ym(l.date) === k); return { k, cost: sum(ls, l => l.cost), liters: sum(ls, l => l.liters), out: sum(db.transfers.filter(t => ym(t.datetime) === k), t => t.liters) } })
  const cur = months[months.length - 1], prev = months[months.length - 2]
  const weeks = [0, 1, 2, 3].map(i => { const ls = db.loads.filter(l => ym(l.date) === m && weekIdx(+l.date.slice(8, 10)) === i); return { i, label: WEEK_LABELS[i], cost: sum(ls, l => l.cost), liters: sum(ls, l => l.liters) } })
  const topWeek = weeks.reduce((b, w) => (w.cost > b.cost ? w : b), weeks[0])
  const vmap = new Map<string, { liters: number; cost: number }>()
  db.loads.filter(l => ym(l.date) === m).forEach(l => { const r = vmap.get(l.vehicleId) ?? { liters: 0, cost: 0 }; r.liters += l.liters; r.cost += l.cost; vmap.set(l.vehicleId, r) })
  const byVehicle = [...vmap.entries()].map(([id, r]) => { const v = db.vehicles.find(x => x.id === id); return { label: v ? `${v.plate} · ${v.name}` : 'Sin vehículo', ...r } }).sort((a, b) => b.cost - a.cost).slice(0, 8)
  const emap = new Map<string, number>()
  db.transfers.filter(t => ym(t.datetime) === m).forEach(t => emap.set(t.equipment || 'Sin destino', (emap.get(t.equipment || 'Sin destino') ?? 0) + t.liters))
  const byEquipment = [...emap.entries()].map(([label, liters]) => ({ label, liters })).sort((a, b) => b.liters - a.liters)
  return { months, cur, prev, price: cur.liters ? cur.cost / cur.liters : 0, costDelta: delta(cur.cost, prev.cost), litersDelta: delta(cur.liters, prev.liters), weeks, topWeek: topWeek.cost > 0 ? topWeek : null, byVehicle, byEquipment }
}

export type Scope = 'mes' | 'anio' | 'todo'
export function routeMetrics(routes: MRoute[], reqs: MReq[], techs: MTech[], m: string, scope: Scope) {
  const rById = new Map(routes.map(r => [r.id, r]))
  const visits = reqs.filter(q => q.route_id && q.status !== 'cancelada' && rById.has(q.route_id))
  const vcount = new Map<string, number>(); visits.forEach(q => vcount.set(q.route_id!, (vcount.get(q.route_id!) ?? 0) + 1))
  const inScope = (d: string) => (scope === 'todo' ? true : scope === 'anio' ? d.slice(0, 4) === m.slice(0, 4) : ym(d) === m)
  const months = lastMonths(m).map(k => { const rs = routes.filter(r => ym(r.depart_date) === k); return { k, rutas: rs.length, cash: sum(rs, r => r.cash), visitas: sum(rs, r => vcount.get(r.id) ?? 0) } })
  const cur = months[months.length - 1], prev = months[months.length - 2]
  const cobrado = (k: string) => sum(reqs.filter(q => q.pay_status === 'pagado' && q.pay_method !== 'saldo' && (q.paid_date ?? '').slice(0, 7) === k), q => q.amount ?? 0)
  const hechasMes = visits.filter(q => q.status === 'hecha' && ym(rById.get(q.route_id!)!.depart_date) === m).length
  const weeks = [0, 1, 2, 3].map(i => { const rs = routes.filter(r => ym(r.depart_date) === m && weekIdx(+r.depart_date.slice(8, 10)) === i); return { i, label: WEEK_LABELS[i], cash: sum(rs, r => r.cash), rutas: rs.length } })
  const topWeek = weeks.reduce((b, w) => (w.cash > b.cash ? w : b), weeks[0])
  const scoped = routes.filter(r => inScope(r.depart_date))
  const cl = new Map<string, { name: string; visitas: number; gasto: number; porCobrar: number }>()
  const get = (name: string) => { const k = norm(name); const e = cl.get(k) ?? { name: name.trim(), visitas: 0, gasto: 0, porCobrar: 0 }; cl.set(k, e); return e }
  scoped.forEach(r => { const n = vcount.get(r.id) ?? 0; if (!n) return; visits.filter(q => q.route_id === r.id).forEach(q => { const e = get(q.client); e.visitas += 1; e.gasto += r.cash / n; if (q.pay_status === 'pendiente') e.porCobrar += q.amount ?? 0 }) })
  const clients = [...cl.values()]
  const tmap = new Map<string, { rutas: number; visitas: number }>()
  scoped.forEach(r => [r.tech_id, ...r.support].filter(Boolean).forEach(id => { const e = tmap.get(id!) ?? { rutas: 0, visitas: 0 }; e.rutas += 1; e.visitas += vcount.get(r.id) ?? 0; tmap.set(id!, e) }))
  const technicians = [...tmap.entries()].map(([id, e]) => ({ name: techs.find(t => t.id === id)?.name ?? '—', ...e }))
  return {
    months, cur, prev, cashDelta: delta(cur.cash, prev.cash), rutasDelta: delta(cur.rutas, prev.rutas), hechasMes,
    cobradoMes: cobrado(m), cobradoPrev: cobrado(prevMonth(m)), porCobrar: sum(reqs.filter(q => q.pay_status === 'pendiente'), q => q.amount ?? 0),
    weeks, topWeek: topWeek.cash > 0 ? topWeek : null,
    topVisitas: [...clients].sort((a, b) => b.visitas - a.visitas).slice(0, 8), topGasto: [...clients].sort((a, b) => b.gasto - a.gasto).slice(0, 8),
    topPorCobrar: clients.filter(c => c.porCobrar > 0).sort((a, b) => b.porCobrar - a.porCobrar).slice(0, 8),
    topTecnicos: [...technicians].sort((a, b) => b.rutas - a.rutas || b.visitas - a.visitas).slice(0, 8),
    scopeRutas: scoped.length, scopeVisitas: sum(scoped, r => vcount.get(r.id) ?? 0), scopeCash: sum(scoped, r => r.cash),
  }
}
