import { bird, butterfly, cat, dog, fish, lion } from './animals'
import type { Model } from './kit'
import { card, picture } from './picture'
import { birthdayCake, christmasTree, iceCream, mountain, palmTree, rainbow, rocket, rose, santa, snowman, stocking, sunflower, tulip, umbrella } from './seasonal'
import { airplane, car, clock, flower, helicopter, house, human, phone, sun, tree } from './things'

/** `tint` is the colour the user drew with; models that have a natural colour ignore it. */
export const BUILDERS: Record<string, (tint?: string) => Model> = {
  cat, dog, bird, car, butterfly, lion, fish, human, tree, flower, house, sun, airplane, helicopter, clock, phone,
  christmasTree, birthdayCake, santa, snowman, stocking, rocket, rainbow, umbrella, iceCream, tulip, rose, sunflower, palmTree, mountain,
}

/** Always the thing that was named, never the user's own lines. */
export function buildModel(id: string, tint?: string): Model {
  const [kind, value = ''] = id.split(/:(.*)/)
  return BUILDERS[id]?.(tint) ?? (kind === 'picture' ? picture(value) : null) ?? card(value || id)
}

export type { Model }
