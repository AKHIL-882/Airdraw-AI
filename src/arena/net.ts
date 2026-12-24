import { RoomHost, TICK_MS } from './host'
import { newRoomCode, type ClientMessage, type ServerMessage } from './room'

export const SERVER_URL = (import.meta.env.VITE_MULTIPLAYER_URL ?? '').replace(/\/$/, '')

export interface Connection {
  send(message: ClientMessage): void
  close(): void
}

interface Listeners {
  onMessage(message: ServerMessage): void
  onClose(reason: string): void
}

interface Profile {
  name: string
  avatar: string
}

/** The same room rules, running in this browser against bots. No server needed. */
export function practice(profile: Profile, bots: number, { onMessage }: Listeners): Connection {
  const host = new RoomHost(newRoomCode())
  const client = host.connect({ create: true, ...profile }, onMessage)
  if (typeof client === 'string') throw new Error(client)
  const send = (message: ClientMessage) => client.receive(JSON.stringify(message), performance.now())
  for (let i = 0; i < bots; i++) send({ t: 'bot' })
  const timer = setInterval(() => host.step(performance.now()), TICK_MS)
  return {
    send,
    close() {
      clearInterval(timer)
      client.leave()
    },
  }
}

export function online(code: string, create: boolean, profile: Profile, { onMessage, onClose }: Listeners): Connection {
  const query = new URLSearchParams({ name: profile.name, avatar: profile.avatar, ...(create ? { create: '1' } : {}) })
  const socket = new WebSocket(`${SERVER_URL.replace(/^http/, 'ws')}/room/${code}?${query}`)
  let closedByUs = false
  let reason = ''
  socket.onmessage = (e) => {
    try {
      const message = JSON.parse(String(e.data)) as ServerMessage
      if (message.t === 'error') reason = message.message
      else onMessage(message)
    } catch {
      // Ignore anything that is not ours.
    }
  }
  socket.onclose = () => !closedByUs && onClose(reason || 'Disconnected from the room.')
  return {
    send: (message) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message)),
    close() {
      closedByUs = true
      socket.close()
    },
  }
}
