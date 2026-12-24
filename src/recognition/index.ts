import { createLocalRecognizer } from './localRecognizer'
import { createRemoteRecognizer } from './remoteRecognizer'

const local = createLocalRecognizer()
const endpoint = import.meta.env.VITE_VISION_ENDPOINT

export const recognizer = endpoint ? createRemoteRecognizer(endpoint, local) : local
export type { Prediction } from './types'
