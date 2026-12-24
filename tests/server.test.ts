import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { BattleRoom } from '../server/worker'
import type { ServerMessage } from '../src/arena/room'

/** Stand-in for the Workers runtime sockets. */
class FakeSocket {
  sent: ServerMessage[] = []
  closed = false
  private listeners: Record<string, ((e: { data?: unknown }) => void)[]> = {}
  accept() {}
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }
  close() {
    this.closed = true
  }
  addEventListener(type: string, listener: (e: { data?: unknown }) => void) {
    ;(this.listeners[type] ??= []).push(listener)
  }
  emit(type: string, data?: unknown) {
    this.listeners[type]?.forEach((l) => l({ data }))
  }
  state() {
    return this.sent.findLast((m) => m.t === 'state')?.state
  }
}

let last: FakeSocket
vi.stubGlobal('WebSocketPair', function () {
  last = new FakeSocket()
  return { 0: {}, 1: last }
})
vi.stubGlobal(
  'Response',
  class {
    status: number
    constructor(_: unknown, init?: { status?: number }) {
      this.status = init?.status ?? 200
    }
  },
)
afterEach(() => vi.useRealTimers())

const join = async (room: BattleRoom, query: string) => {
  await room.fetch(new Request(`https://x.test/room/ABC234?${query}`))
  return last
}

describe('multiplayer worker', () => {
  it('rejects bad codes, plain requests and unknown origins before reaching a room', async () => {
    const env = { ALLOWED_ORIGINS: 'https://good.test', ROOMS: { idFromName: () => 1, get: () => ({ fetch: async () => new Response(null) }) } }
    const get = (path: string, headers: Record<string, string> = {}) => worker.fetch(new Request(`https://x.test${path}`, { headers }), env)
    expect((await get('/room/nope')).status).toBe(404)
    expect((await get('/room/ABC234')).status).toBe(426)
    expect((await get('/room/ABC234', { Upgrade: 'websocket', Origin: 'https://evil.test' })).status).toBe(403)
  })

  it('creates, joins, plays and leaves a room', async () => {
    vi.useFakeTimers()
    const room = new BattleRoom()
    const missing = await join(room, 'name=Z')
    expect(missing.sent[0]).toMatchObject({ t: 'error', message: 'No room has that code.' })

    const ann = await join(room, 'create=1&name=Ann')
    const bob = await join(room, 'name=Bob')
    const taken = await join(room, 'create=1&name=Eve')
    expect(taken.closed).toBe(true)

    ann.emit('message', 'not json')
    ann.emit('message', 'x'.repeat(5000))
    ann.emit('message', '{"t":"start"}')
    vi.advanceTimersByTime(100)
    expect(bob.state()).toMatchObject({ phase: 'playing', players: [{ name: 'Ann' }, { name: 'Bob' }] })

    bob.emit('close')
    vi.advanceTimersByTime(100)
    expect(ann.state()?.players).toHaveLength(1)
    ann.emit('close')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('drops messages above the rate limit', async () => {
    vi.useFakeTimers()
    const room = new BattleRoom()
    const ann = await join(room, 'create=1&name=Ann')
    await join(room, 'name=Bob')
    for (let i = 0; i < 200; i++) ann.emit('message', '{"t":"bot"}')
    vi.advanceTimersByTime(60)
    expect(ann.state()?.players).toHaveLength(8)
  })
})
