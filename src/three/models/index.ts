import type { Stroke } from '../../drawing/strokes'
import { bird, butterfly, cat, dog, fish, lion } from './animals'
import { doodle } from './doodle'
import type { Model } from './kit'
import { birthdayCake, christmasTree, iceCream, palmTree, rainbow, rocket, rose, santa, snowman, stocking, sunflower, tulip, umbrella } from './seasonal'
import { airplane, car, clock, flower, helicopter, house, human, phone, sun, tree } from './things'

/** `tint` is the colour the user drew with; models that have a natural colour ignore it. */
export const BUILDERS: Record<string, (tint?: string) => Model> = {
  cat, dog, bird, car, butterfly, lion, fish, human, tree, flower, house, sun, airplane, helicopter, clock, phone,
  christmasTree, birthdayCake, santa, snowman, stocking, rocket, rainbow, umbrella, iceCream, tulip, rose, sunflower, palmTree,
}

export const buildModel = (id: string, strokes: Stroke[], tint?: string): Model => BUILDERS[id]?.(tint) ?? doodle(strokes)

export type { Model }
