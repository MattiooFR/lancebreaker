// Porte unique vers le langage d'ombrage de three (TSL), non typé : les types officiels sont trop étroits pour nos graphes.
import * as TSL from 'three/tsl'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const T = TSL as any
