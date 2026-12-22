// Settings, kept on this device (not in the save, so a phone and a PC can differ).
import { numbers } from './format'

const KEY = 'deepstatic.settings'
export const prefs = { hold: true, floaters: true, shake: true, flashes: true, goal: true, away: true, full: false, battery: false, awake: false, auto: false }
export type Pref = keyof typeof prefs
/** What the settings page lists: name, and what it does. `auto` is the raid's own switch, only remembered here. */
export const PREFS: [head: string, list: [Pref, string, string][]][] = [
  ['Playing', [['hold', 'Hold to dig', 'Keep a finger or the mouse on the drill'], ['goal', 'Show the goal', 'The card and arrow with what to do next'], ['away', 'Welcome back note', 'What the town made while you were away']]],
  ['Picture', [['floaters', 'Floating numbers', 'What you dig, sell and hit for'], ['shake', 'Screen shake', 'Gems, bosses and big hits'], ['flashes', 'Bright flashes', 'In raids'], ['full', 'Full numbers', '12,500 instead of 12.5K']]],
  ['Device', [['battery', 'Battery saver', 'Draws half as often'], ['awake', 'Keep the screen on', 'While the game is open']]],
]
try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>; for (const k of Object.keys(prefs) as Pref[]) if (typeof v[k] === 'boolean') prefs[k] = v[k] } catch { /* the usual ones */ }

let lock: { release(): Promise<void> } | null = null
async function stayAwake() {
  const nav = navigator as unknown as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void> }> } }
  try { await lock?.release(); lock = null; if (prefs.awake && !document.hidden) lock = await nav.wakeLock?.request('screen') ?? null } catch { /* not allowed right now */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && prefs.awake) void stayAwake() })
function apply() {
  numbers.full = prefs.full
  document.documentElement.classList.toggle('no-goal', !prefs.goal)
}
apply()
if (prefs.awake) void stayAwake()
export function setPref(k: Pref, v: boolean) {
  prefs[k] = v
  try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* storage blocked */ }
  apply()
  if (k === 'awake') void stayAwake()
}
