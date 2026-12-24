/**
 * Multiplayer server: one Durable Object per room. Deploy separately from the site with
 * `npx wrangler deploy -c server/wrangler.toml`.
 */
import { RoomHost, TICK_MS } from '../src/arena/host'
import { ROOM_CODE, type ServerMessage } from '../src/arena/room'

interface Env {
  ROOMS: { idFromName(name: string): unknown; get(id: unknown): { fetch(request: Request): Promise<Response> } }
  /** Comma separated list of site origins allowed to connect. Empty allows any. */
  ALLOWED_ORIGINS?: string
}

interface ServerSocket {
  accept(): void
  send(data: string): void
  close(code?: number, reason?: string): void
  addEventListener(type: 'message' | 'close' | 'error', listener: (event: { data?: unknown }) => void): void
}

declare const WebSocketPair: new () => { 0: unknown; 1: ServerSocket }

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const code = /^\/room\/([^/]+)$/.exec(url.pathname)?.[1] ?? ''
    if (!ROOM_CODE.test(code)) return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean)
    if (allowed.length && !allowed.includes(request.headers.get('Origin') ?? '')) return new Response('Forbidden', { status: 403 })
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request)
  },
}

export class BattleRoom {
  private host: RoomHost | null = null
  private timer: ReturnType<typeof setInterval> | null = null

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    this.host ??= new RoomHost(url.pathname.split('/').pop()!)
    const host = this.host
    const pair = new WebSocketPair()
    const socket = pair[1]
    socket.accept()

    const send = (message: ServerMessage) => {
      try {
        socket.send(JSON.stringify(message))
      } catch {
        // The close handler removes the player.
      }
    }
    const client = host.connect(
      { create: url.searchParams.get('create') === '1', name: url.searchParams.get('name'), avatar: url.searchParams.get('avatar') },
      send,
    )
    if (typeof client === 'string') {
      send({ t: 'error', message: client })
      socket.close(1008, client)
    } else {
      let gone = false
      const leave = () => {
        if (gone) return
        gone = true
        client.leave()
        if (host.empty && this.timer) {
          clearInterval(this.timer)
          this.timer = null
          this.host = null
        }
      }
      socket.addEventListener('message', (e) => client.receive(e.data, Date.now()))
      socket.addEventListener('close', leave)
      socket.addEventListener('error', leave)
      this.timer ??= setInterval(() => host.step(Date.now()), TICK_MS)
    }
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit)
  }
}
