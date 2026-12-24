import type { SoundId } from '../audio/engine'
import { subjectFor } from '../recognition/semantic'

export interface ObjectAction {
  id: string
  label: string
  sound?: SoundId
}

export interface ObjectDef {
  id: string
  name: string
  emoji: string
  /** Recognizer or user labels that map to this object. */
  aliases: string[]
  /** The first action is the idle state. */
  actions: ObjectAction[]
  /** Action triggered by tapping the object. */
  tap: string
}

const act = (id: string, label: string, sound?: SoundId): ObjectAction => ({ id, label, sound })
const def = (id: string, name: string, emoji: string, aliases: string[], tap: string, actions: ObjectAction[]): ObjectDef => ({
  id,
  name,
  emoji,
  aliases,
  tap,
  actions,
})

export const CATALOG: ObjectDef[] = [
  def('christmasTree', 'Christmas tree', '🎄', ['christmas tree', 'decorated christmas tree', 'xmas tree'], 'lights', [
    act('idle', 'Twinkle', 'jingle'),
    act('lights', 'Light show', 'jingle'),
    act('spin', 'Spin', 'sparkle'),
  ]),
  def('birthdayCake', 'Birthday cake', '🎂', ['birthday cake', 'cake', 'birthday cake with candles'], 'blow', [
    act('idle', 'Candles', 'birthday'),
    act('blow', 'Blow out', 'whoosh'),
    act('party', 'Party', 'cheer'),
  ]),
  def('santa', 'Santa Claus', '🎅', ['santa claus', 'santa claus character'], 'laugh', [
    act('idle', 'Stand', 'jingle'),
    act('wave', 'Wave', 'jingle'),
    act('laugh', 'Ho ho ho', 'hoho'),
    act('walk', 'Walk', 'steps'),
  ]),
  def('snowman', 'Snowman', '⛄', ['snowman with scarf and hat'], 'hat', [
    act('idle', 'Stand'),
    act('wave', 'Wave', 'chime'),
    act('hat', 'Hat trick', 'pop'),
    act('snow', 'Let it snow', 'breeze'),
  ]),
  def('stocking', 'Christmas stocking', '🧦', ['christmas stocking', 'decorated christmas stocking'], 'surprise', [
    act('idle', 'Hang', 'jingle'),
    act('swing', 'Swing', 'jingle'),
    act('surprise', 'Surprise', 'pop'),
  ]),
  def('rocket', 'Space rocket', '🚀', ['space rocket', 'spaceship'], 'launch', [
    act('idle', 'Standby', 'engineIdle'),
    act('launch', 'Launch', 'launch'),
    act('orbit', 'Orbit', 'jet'),
  ]),
  def('rainbow', 'Rainbow', '🌈', [], 'grow', [act('idle', 'Float', 'breeze'), act('grow', 'Appear', 'harp'), act('shine', 'Shine', 'harp')]),
  def('umbrella', 'Umbrella', '☂️', ['open umbrella'], 'spin', [
    act('idle', 'Sway'),
    act('spin', 'Twirl', 'whoosh'),
    act('open', 'Open up', 'pop'),
    act('rain', 'Rain', 'rain'),
  ]),
  def('iceCream', 'Ice cream', '🍦', ['ice cream', 'ice cream cone'], 'wobble', [act('idle', 'Cone', 'chime'), act('wobble', 'Wobble', 'boing'), act('spin', 'Spin', 'sparkle')]),
  def('tulip', 'Tulip', '🌷', [], 'bloom', [act('idle', 'Sway', 'breeze'), act('bloom', 'Bloom', 'chime')]),
  def('rose', 'Rose', '🌹', [], 'bloom', [act('idle', 'Sway', 'breeze'), act('bloom', 'Bloom', 'chime')]),
  def('sunflower', 'Sunflower', '🌻', [], 'bloom', [act('idle', 'Sway', 'breeze'), act('bloom', 'Bloom', 'chime')]),
  def('palmTree', 'Palm tree', '🌴', ['palm tree'], 'storm', [act('idle', 'Sway', 'rustle'), act('storm', 'Sea wind', 'breeze')]),
  def('cat', 'Cat', '🐱', ['kitten', 'kitty'], 'jump', [
    act('idle', 'Purr', 'purr'),
    act('walk', 'Walk'),
    act('jump', 'Jump', 'meow'),
    act('sit', 'Sit', 'purr'),
    act('look', 'Look around', 'meow'),
  ]),
  def('dog', 'Dog', '🐶', ['puppy'], 'jump', [
    act('idle', 'Idle', 'pant'),
    act('walk', 'Walk', 'pant'),
    act('run', 'Run', 'bark'),
    act('jump', 'Jump', 'bark'),
    act('wag', 'Wag tail', 'bark'),
    act('growl', 'Growl', 'growl'),
  ]),
  def('bird', 'Bird', '🐦', ['parrot', 'owl', 'duck'], 'hop', [
    act('idle', 'Perch', 'chirp'),
    act('fly', 'Fly', 'chirp'),
    act('hop', 'Hop', 'chirp'),
  ]),
  def('car', 'Car', '🚗', ['police car'], 'horn', [
    act('idle', 'Idle', 'engineIdle'),
    act('drive', 'Drive', 'engine'),
    act('horn', 'Horn', 'horn'),
  ]),
  def('butterfly', 'Butterfly', '🦋', [], 'spin', [
    act('idle', 'Rest', 'flutter'),
    act('fly', 'Fly', 'flutter'),
    act('spin', 'Twirl', 'sparkle'),
  ]),
  def('lion', 'Lion', '🦁', [], 'roar', [act('idle', 'Idle', 'growl'), act('walk', 'Walk'), act('roar', 'Roar', 'roar')]),
  def('fish', 'Fish', '🐟', [], 'flip', [act('idle', 'Float', 'bubbles'), act('swim', 'Swim', 'bubbles'), act('flip', 'Flip', 'splash')]),
  def('human', 'Human', '🧍', ['person', 'face', 'smiley face', 'man', 'woman'], 'wave', [
    act('idle', 'Stand'),
    act('walk', 'Walk', 'steps'),
    act('wave', 'Wave', 'hello'),
    act('talk', 'Talk', 'talk'),
  ]),
  def('tree', 'Tree', '🌳', [], 'shake', [act('idle', 'Sway', 'rustle'), act('shake', 'Shake', 'rustle')]),
  def('flower', 'Flower', '🌸', [], 'bloom', [act('idle', 'Sway', 'breeze'), act('bloom', 'Bloom', 'chime')]),
  def('house', 'House', '🏠', ['home'], 'door', [act('idle', 'Home'), act('door', 'Open door', 'creak'), act('bell', 'Doorbell', 'doorbell')]),
  def('sun', 'Sun', '☀️', [], 'flare', [act('idle', 'Shine', 'warmth'), act('flare', 'Flare', 'sparkle')]),
  def('airplane', 'Airplane', '✈️', ['aeroplane', 'plane'], 'roll', [
    act('idle', 'Cruise', 'jet'),
    act('fly', 'Fly', 'jet'),
    act('roll', 'Barrel roll', 'whoosh'),
  ]),
  def('helicopter', 'Helicopter', '🚁', [], 'spin', [act('idle', 'Hover', 'rotor'), act('fly', 'Fly', 'rotor'), act('spin', 'Spin', 'rotor')]),
  def('clock', 'Clock', '🕰️', ['alarm clock'], 'alarm', [act('idle', 'Tick', 'tick'), act('alarm', 'Alarm', 'alarm')]),
  def('phone', 'Phone', '📱', ['cell phone', 'telephone', 'mobile'], 'ring', [act('idle', 'Idle'), act('ring', 'Ring', 'ringtone')]),
]

/** Anything without a dedicated model comes to life as the user's own drawing in 3D. */
export const DOODLE: ObjectDef = def('doodle', 'Your drawing', '✨', [], 'bounce', [
  act('idle', 'Float', 'chime'),
  act('bounce', 'Bounce', 'pop'),
  act('spin', 'Spin', 'whoosh'),
])

export function resolveObject(label: string): ObjectDef {
  const key = (subjectFor(label)?.model ?? label).trim().toLowerCase()
  return CATALOG.find((o) => o.id.toLowerCase() === key || o.name.toLowerCase() === key || o.aliases.includes(key)) ?? DOODLE
}
