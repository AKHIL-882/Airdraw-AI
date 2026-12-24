export interface Subject {
  /** Name shown to the user. */
  label: string
  /** 3D asset that represents it. */
  model: string
  category: 'holiday' | 'food' | 'nature' | 'animal' | 'vehicle' | 'place' | 'object' | 'character' | 'weather'
  /** Phrase the vision model compares the drawing against. */
  prompt: string
  /** Quick, Draw! labels that point to the same family. */
  base: string[]
}

const s = (label: string, model: string, category: Subject['category'], prompt: string, ...base: string[]): Subject => ({ label, model, category, prompt, base })

export const SUBJECTS: Subject[] = [
  s('Decorated Christmas tree', 'christmasTree', 'holiday', 'a christmas tree with a star and ornaments', 'tree'),
  s('Tree', 'tree', 'nature', 'a leafy tree with a round crown', 'tree'),
  s('Palm tree', 'palmTree', 'nature', 'a palm tree', 'palm tree'),
  s('Birthday cake with candles', 'birthdayCake', 'food', 'a birthday cake with candles', 'birthday cake', 'cake'),
  s('Santa Claus character', 'santa', 'character', 'santa claus', 'face', 'smiley face'),
  s('Snowman with scarf and hat', 'snowman', 'holiday', 'a snowman', 'snowman'),
  s('Space rocket', 'rocket', 'vehicle', 'a space rocket'),
  s('Rainbow', 'rainbow', 'weather', 'a rainbow', 'rainbow'),
  s('Open umbrella', 'umbrella', 'object', 'an open umbrella', 'umbrella'),
  s('Ice cream cone', 'iceCream', 'food', 'an ice cream cone', 'ice cream'),
  s('Decorated Christmas stocking', 'stocking', 'holiday', 'a christmas stocking', 'sock'),
  s('Tulip', 'tulip', 'nature', 'a tulip flower', 'flower'),
  s('Rose', 'rose', 'nature', 'a rose flower', 'flower'),
  s('Sunflower', 'sunflower', 'nature', 'a sunflower', 'flower'),
  s('Daisy', 'flower', 'nature', 'a daisy flower with petals', 'flower'),
  s('House', 'house', 'place', 'a house with a roof, door and windows', 'house'),
  s('Aircraft', 'airplane', 'vehicle', 'an airplane', 'airplane'),
  s('Helicopter', 'helicopter', 'vehicle', 'a helicopter', 'helicopter'),
  s('Car', 'car', 'vehicle', 'a car', 'car', 'police car'),
  s('Butterfly', 'butterfly', 'animal', 'a butterfly', 'butterfly'),
  s('Cat', 'cat', 'animal', 'a cat', 'cat'),
  s('Dog', 'dog', 'animal', 'a dog', 'dog'),
  s('Lion', 'lion', 'animal', 'a lion', 'lion'),
  s('Bird', 'bird', 'animal', 'a bird', 'bird', 'owl', 'parrot', 'duck'),
  s('Fish', 'fish', 'animal', 'a fish', 'fish'),
  s('Person', 'human', 'character', 'a stick figure of a person'),
  s('Sun', 'sun', 'weather', 'the sun with rays', 'sun'),
  s('Clock', 'clock', 'object', 'a clock', 'clock', 'alarm clock'),
  s('Phone', 'phone', 'object', 'a mobile phone', 'cell phone', 'telephone'),
]
