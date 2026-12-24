import { describe, expect, it } from 'vitest'
import { newRoomCode, Room, ROOM_CODE, RULES, type ClientMessage } from '../src/arena/room'

function duel() {
  const room = new Room('ABC234', () => 0.5)
  room.join('a', 'Ann', '🦊')
  room.join('b', '<img src=x>Bob!!', 'nonsense')
  room.handle('a', { t: 'start' }, 0)
  return room
}
const player = (room: Room, id: string) => room.snapshot(0).players.find((p) => p.id === id)!
function run(room: Room, from: number, ms: number) {
  const events = []
  for (let t = from; t <= from + ms; t += 33) events.push(...room.tick(t))
  return events
}
const shootAt = (room: Room, from: string, to: string, message: ClientMessage, now: number) => {
  const target = player(room, to)
  room.handle(from, { t: 'aim', x: target.x, y: target.y }, now)
  room.handle(from, message, now)
}

describe('battle room', () => {
  it('sanitises players and needs two of them to start', () => {
    const solo = new Room('ABC234')
    solo.join('a', 'Ann', '🦊')
    solo.handle('a', { t: 'start' }, 0)
    expect(solo.phase).toBe('lobby')
    expect(player(duel(), 'b')).toMatchObject({ name: 'img srcxBob', avatar: '🦊' })
  })

  it('only lets the host start', () => {
    const room = new Room('ABC234')
    room.join('a', 'A', '🦊')
    room.join('b', 'B', '🐼')
    room.handle('b', { t: 'start' }, 0)
    expect(room.phase).toBe('lobby')
  })

  it('damages on a hit, blocks with a shield and enforces cooldowns', () => {
    const room = duel()
    shootAt(room, 'a', 'b', { t: 'fire' }, 10)
    room.handle('a', { t: 'fire' }, 20)
    expect(player(room, 'a').ammo).toBe(RULES.ammo - 1)
    run(room, 30, 1500)
    expect(player(room, 'b').hp).toBe(RULES.hp - 8)
    expect(player(room, 'a').score).toBe(8)

    room.handle('b', { t: 'shield', on: true }, 1600)
    shootAt(room, 'a', 'b', { t: 'fire' }, 1600)
    expect(run(room, 1600, 1200).some((e) => e.type === 'block')).toBe(true)
    expect(player(room, 'b').hp).toBe(RULES.hp - 8)
  })

  it('ignores hostile values', () => {
    const room = duel()
    const x = player(room, 'a').x
    room.handle('a', { t: 'move', dx: 1e9, dy: NaN }, 0)
    expect(player(room, 'a').x - x).toBeCloseTo(RULES.step)
    room.handle('a', { t: 'throw', ball: 'nuke', power: 99 }, 0)
    room.handle('a', null as never, 0)
    expect(room.snapshot(0).shots).toHaveLength(0)
  })

  it('knocks out, respawns and declares a winner', () => {
    const room = duel()
    let now = 10
    for (let i = 0; room.phase === 'playing' && i < 80; i++) {
      shootAt(room, 'a', 'b', { t: 'throw', ball: 'fire', power: 1 }, now)
      run(room, now, 3500)
      now += 3600
      if (now > 100_000) break
    }
    expect(room.phase).toBe('over')
    expect(room.winner).toBe('a')
    expect(player(room, 'a').kos).toBeGreaterThanOrEqual(2)
  })

  it('has no friendly fire in team battle, and bots fight back', () => {
    const room = new Room('ABC234', () => 0.3)
    room.join('a', 'A', '🦊')
    room.handle('a', { t: 'mode', mode: 'team' }, 0)
    for (let i = 0; i < 3; i++) room.handle('a', { t: 'bot' }, 0)
    room.handle('a', { t: 'start' }, 0)
    const events = run(room, 0, 6000)
    expect(events.some((e) => e.type === 'fire')).toBe(true)
    const teams = new Map(room.snapshot(0).players.map((p) => [p.id, p.team]))
    for (const e of events) if (e.type === 'ko') expect(teams.get(e.to)).not.toBe(teams.get(e.by))
  })

  it('makes unambiguous room codes and limits room size', () => {
    expect(newRoomCode()).toMatch(ROOM_CODE)
    const room = new Room('ABC234')
    for (let i = 0; i < 8; i++) expect(room.join(`p${i}`, 'x', '🦊')).toBeNull()
    expect(room.join('p9', 'x', '🦊')).toMatch(/full/)
  })
})
