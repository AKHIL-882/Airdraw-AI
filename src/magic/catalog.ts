export type EffectId =
  | 'hearts' | 'heartExplosion' | 'glowHearts' | 'thumbsUp' | 'thumbsDown' | 'peace' | 'burst' | 'energy'
  | 'trails' | 'confetti' | 'fireworks' | 'portal' | 'beam' | 'transform' | 'flowers' | 'lightning' | 'boom'
  | 'butterflies' | 'grab' | 'expand' | 'shrink' | 'rotate'

export interface GestureDef {
  id: string
  name: string
  emoji: string
  effect: EffectId
  /** Dynamic gestures are recognized from motion over time, static ones from a held pose. */
  kind: 'static' | 'dynamic'
  howTo: string
}

const g = (id: string, name: string, emoji: string, effect: EffectId, kind: GestureDef['kind'], howTo: string): GestureDef => ({ id, name, emoji, effect, kind, howTo })

export const GESTURES: GestureDef[] = [
  g('fingerHeart', 'Korean finger heart', '🫰', 'hearts', 'static', 'Cross the tips of your thumb and index finger, other fingers curled'),
  g('miniHeart', 'Mini finger heart', '🤏', 'hearts', 'static', 'Cross the tips of your thumb and pinky, other fingers curled'),
  g('doubleHeart', 'Double finger heart', '💕', 'hearts', 'static', 'A finger heart with each hand'),
  g('twoHandHeart', 'Two-hand heart', '🫶', 'heartExplosion', 'static', 'Curve both hands: index tips touch above, thumb tips touch below'),
  g('thumbIndexHeart', 'Thumb and index heart', '💗', 'heartExplosion', 'static', 'Index tips and thumb tips touch, other fingers curled'),
  g('heartFrame', 'Heart frame', '💞', 'glowHearts', 'static', 'A large two-hand heart with a wide opening'),
  g('iLoveYou', 'I love you (ASL)', '🤟', 'glowHearts', 'static', 'Thumb, index and pinky up'),
  g('boom', 'BOOM', '🎉', 'boom', 'dynamic', 'Make two fists, then fling both hands open and apart'),
  g('thumbsUp', 'Thumbs up', '👍', 'thumbsUp', 'static', 'Thumb pointing up'),
  g('thumbsDown', 'Thumbs down', '👎', 'thumbsDown', 'static', 'Thumb pointing down'),
  g('peace', 'Peace sign', '✌️', 'peace', 'static', 'Index and middle fingers up'),
  g('openPalm', 'Open palm', '✋', 'burst', 'static', 'All fingers out, held still. Keep holding to freeze time'),
  g('fist', 'Closed fist', '✊', 'energy', 'static', 'Gather particles into an energy ball, open to release'),
  g('wave', 'Waving', '👋', 'trails', 'dynamic', 'Wave an open hand side to side'),
  g('clap', 'Clapping', '👏', 'confetti', 'dynamic', 'Bring both hands together quickly'),
  g('handsUp', 'Both hands up', '🙌', 'fireworks', 'static', 'Both open hands high. Lean left or right to steer'),
  g('ok', 'OK sign', '👌', 'portal', 'static', 'Thumb and index make a ring, other fingers out'),
  g('point', 'Pointing finger', '☝️', 'beam', 'static', 'Point with your index finger'),
  g('snap', 'Finger snap', '🫰', 'transform', 'dynamic', 'Snap your thumb and middle finger'),
  g('namaste', 'Namaste', '🙏', 'flowers', 'static', 'Press your palms together, fingers up'),
  g('rock', 'Rock sign', '🤘', 'lightning', 'static', 'Index and pinky up, thumb tucked'),
  g('pinch', 'Pinch', '🤏', 'grab', 'static', 'Touch thumb and index tips to grab the 3D object'),
  g('apart', 'Hands moving apart', '↔️', 'expand', 'dynamic', 'Pinch with both hands and pull apart'),
  g('together', 'Hands moving together', '🤲', 'shrink', 'dynamic', 'Pinch with both hands and bring them closer'),
  g('rotate', 'Both hands rotating', '🔄', 'rotate', 'dynamic', 'Pinch with both hands and turn them like a wheel'),
]

export const GESTURE_BY_ID = new Map(GESTURES.map((d) => [d.id, d]))

export const EFFECT_NAMES: Record<EffectId, string> = {
  hearts: 'Love rain', heartExplosion: 'Heart explosion', glowHearts: 'Glowing hearts', thumbsUp: 'Thumbs-up party',
  thumbsDown: 'Falling frowns', peace: 'Peace symbols', burst: 'Particle burst', energy: 'Energy ball',
  trails: 'Magic trails', confetti: 'Confetti', fireworks: 'Fireworks', portal: 'Magic portal', beam: 'Light beam',
  transform: 'Transformation', flowers: 'Flower shower', lightning: 'Neon lightning', boom: 'BOOM celebration',
  butterflies: 'Butterfly magic', grab: 'Grab object', expand: 'Expand object', shrink: 'Shrink object', rotate: 'Rotate object',
}

/** Effects a custom gesture can trigger (object manipulation needs live two-hand motion). */
export const ASSIGNABLE_EFFECTS = (Object.keys(EFFECT_NAMES) as EffectId[]).filter((e) => !['grab', 'expand', 'shrink', 'rotate'].includes(e))
