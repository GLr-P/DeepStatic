// Headless balance bot: plays whole runs with simple strategies so every build path can be checked for depth reached
// and run length. Prints a table; assertions keep the numbers in a sane band.
import { describe, expect, it } from 'vitest'
import * as C from './content'
import { newMeta, type Meta } from './meta'
import * as R from './run'
import { SEG, stratumOf } from './world'

interface Result { name: string; strata: number; minutes: number; seals: number; cores: number; kills: number; died: boolean }

function play(name: string, meta: Meta, rigId: string, focus: C.Tag | null, active: boolean, seed: number, maxMin = 60): Result {
  const run = R.newRun(meta, rigId, seed)
  let s = R.computeStats(meta, run)
  const dt = 0.1
  const rank = { common: 0, rare: 1, epic: 2, fused: 3, relic: 3 }
  for (let i = 0; run.time < maxMin * 60 && !run.over; i++) {
    R.tick(run, s, dt)
    run.ev.length = 0
    if (active && i % 3 === 0) {
      R.tapDrill(run, s)
      const e = run.enemies.find((x) => !x.boss)
      if (e) R.tapEnemy(run, s, e.id)
    }
    if (i % 10 !== 0) continue
    let o = R.currentOffer(run, meta, s)
    for (let g = 0; o && g < 50; g++) {
      const score = (id: string) => {
        const c = C.coreDef(id)
        if (!c) return 0
        return (focus && c.tags.includes(focus) ? 10 : 0) + rank[c.rarity]
      }
      const best = o.kind === 'relic' ? 0 : o.ids.map((id, k) => [score(id), k]).sort((a, b) => b[0] - a[0])[0][1]
      R.choose(run, best)
      s = R.computeStats(meta, run)
      o = R.currentOffer(run, meta, s)
    }
    R.overclock(run, s)
    if (active) {
      const tipSeg = Math.floor(run.depth / SEG)
      for (let seg = tipSeg; seg > tipSeg - 18 && seg > 0; seg--) R.mineVein(run, s, seg)
    }
    const ids: C.UpgradeId[] = ['drill', 'value', 'power', 'rate', 'hull', 'cool', ...(active ? (['tap'] as C.UpgradeId[]) : [])]
    for (let k = 0; k < 30; k++) {
      const opts = ids.filter((id) => !R.upgradeMaxed(run, id)).map((id) => ({ id, c: C.upgradeCost(id, run.levels[id]) })).sort((a, b) => a.c - b.c)
      if (!opts.length || opts[0].c > run.money) break
      R.buyUpgrade(run, opts[0].id)
      s = R.computeStats(meta, run)
    }
  }
  return { name, strata: stratumOf(run.depth), minutes: Math.round(run.time / 6) / 10, seals: run.bossesBeaten, cores: run.cores.length, kills: run.kills, died: run.over }
}

const unlocked = (): Meta => {
  const m = newMeta()
  for (const id of ['tag_growth', 'tag_swarm', 'tag_void', 'rig_breaker']) m.nodes[id] = 1
  return m
}

describe('balance', () => {
  it('first run (no unlocks) ends in a sensible band', () => {
    const rows = [1, 2, 3].flatMap((seed) => [
      play('first, idle', newMeta(), 'excavator', null, false, seed),
      play('first, active', newMeta(), 'excavator', null, true, seed),
    ])
    console.table(rows)
    for (const r of rows) {
      expect(r.died).toBe(true)
      expect(r.strata).toBeGreaterThanOrEqual(3)
      expect(r.minutes).toBeGreaterThanOrEqual(4)
    }
  })

  it('every build focus is viable', () => {
    const rows: Result[] = []
    for (const rig of C.RIGS) for (const seed of [11, 12]) rows.push(play(`${rig.tag} focus`, unlocked(), rig.id, rig.tag, false, seed))
    console.table(rows)
    const byTag = new Map<string, number>()
    for (const r of rows) byTag.set(r.name, Math.max(byTag.get(r.name) ?? 0, r.strata))
    const best = Math.max(...byTag.values())
    for (const [, st] of byTag) expect(st).toBeGreaterThanOrEqual(Math.max(12, best * 0.45))
  })
})
