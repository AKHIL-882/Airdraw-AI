import { ROOM_CODE, Room, type ClientMessage, type ServerMessage } from './room'

/** Messages a client may send per second before the rest are dropped. */
const RATE_LIMIT = 60
const MAX_MESSAGE = 200
export const TICK_MS = 50

type Send = (message: ServerMessage) => void

export interface Client {
  id: string
  receive(raw: unknown, now: number): void
  leave(): void
}

/** Connects sockets (or the local player) to a room: validates input, limits rates and broadcasts state. */
export class RoomHost {
  readonly room: Room
  private clients = new Map<string, Send>()
  private nextId = 1

  constructor(code: string, random?: () => number) {
    this.room = new Room(code, random)
  }

  get empty() {
    return this.clients.size === 0
  }

  /** Returns a client, or the reason the connection is refused. */
  connect(options: { create: boolean; name: unknown; avatar: unknown }, send: Send): Client | string {
    if (!ROOM_CODE.test(this.room.code)) return 'That room code is not valid.'
    if (options.create && !this.empty) return 'That room code is already in use. Try again.'
    if (!options.create && this.empty) return 'No room has that code.'
    const id = `p${this.nextId++}`
    const refused = this.room.join(id, options.name, options.avatar)
    if (refused) return refused
    this.clients.set(id, send)
    send({ t: 'welcome', you: id })

    let windowStart = 0
    let count = 0
    return {
      id,
      receive: (raw, now) => {
        if (now - windowStart >= 1000) {
          windowStart = now
          count = 0
        }
        if (++count > RATE_LIMIT || typeof raw !== 'string' || raw.length > MAX_MESSAGE) return
        try {
          this.room.handle(id, JSON.parse(raw) as ClientMessage, now)
        } catch {
          // Malformed input is ignored.
        }
      },
      leave: () => {
        this.clients.delete(id)
        this.room.leave(id)
        // A room with only bots left starts over.
        if (this.empty) this.room.phase = 'lobby'
      },
    }
  }

  step(now: number) {
    const events = this.room.tick(now)
    const message: ServerMessage = { t: 'state', state: this.room.snapshot(now), events }
    for (const send of this.clients.values()) send(message)
  }
}
