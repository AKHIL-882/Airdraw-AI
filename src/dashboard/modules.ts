export const MODULES = [
  { id: 'ninja', icon: '🥷', name: 'Ninja Magic', about: 'Charge and throw energy balls' },
  { id: 'arena', icon: '⚔️', name: 'Multiplayer Battle Arena', about: 'Cartoon blasters and shields' },
  { id: 'draw', icon: '✏️', name: 'Air Drawing', about: 'Draw in the air and bring it to life' },
  { id: 'magic', icon: '🪄', name: 'Gesture Magic', about: 'Hand gestures launch effects' },
  { id: 'face', icon: '😊', name: 'Face Emoji Studio', about: 'Emojis mirror your face' },
  { id: 'playground', icon: '🧊', name: '3D Object Playground', about: 'Every 3D object, ready to play' },
  { id: 'gallery', icon: '📖', name: 'Gesture Gallery', about: 'All gestures and how to make them' },
  { id: 'settings', icon: '⚙️', name: 'Settings', about: 'Sound, quality, recognition, data' },
] as const

export type ModuleId = (typeof MODULES)[number]['id']
