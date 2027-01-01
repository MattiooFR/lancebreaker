/** État commun à tout le décor : les réglages d'ambiance vus par les shaders. */
import { Color, Vector2, Vector3, Vector4 } from 'three/webgpu'
import { t } from './outils'

const { uniform, uniformArray } = t

export type NomAmbiance = 'aube' | 'plomb' | 'pluie' | 'neige' | 'nuit'
export type Qualite = 'ultra' | 'cinema' | 'haute' | 'fluide'
/** du plus beau au plus léger ; « ultra » demande une carte graphique très puissante */
export const QUALITES: Qualite[] = ['ultra', 'cinema', 'haute', 'fluide']
/** les deux qualités les plus belles partagent la plupart de leurs réglages */
export const belle = (q: Qualite): boolean => q === 'cinema' || q === 'ultra'
/** Où il y a de l'eau : écrit par le sol, nul partout ailleurs, lu par les reflets de la chaîne d'image (alpha des normales). */
export const masqueEau = t.property('float', 'masqueEau')

export const U = {
  temps: uniform(0), tempsPrec: uniform(0),
  camera: uniform(new Vector3(0, 2.6, 48)), cameraPrec: uniform(new Vector3(0, 2.6, 48)),
  /** vitesse de l'œil (m/s), lissée : la pluie arrive de face au galop */ allure: uniform(new Vector3()),
  /** où regarde le public (x, z) */
  foyer: uniform(new Vector2()),
  vent: uniform(new Vector2(0.8, 0.35)), force: uniform(1),
  excitation: uniform(0.2), excitationPrec: uniform(0.2),
  soleil: uniform(new Vector3(-0.48, 0.26, -0.84)), couleurSoleil: uniform(new Color(8.5, 6.3, 4)),
  /** irradiance du ciel, pour les objets éclairés à la main (lointain) */
  cielHaut: uniform(new Color(0.3, 0.4, 0.5)),
  brumeSoleil: uniform(new Color(1.8, 1.4, 0.8)), brumeOmbre: uniform(new Color(0.45, 0.5, 0.5)),
  /** x densité au sol, y décroissance avec l'altitude, z nappe basse, w hauteur de la nappe */
  brume: uniform(new Vector4(0.002, 0.03, 0.004, 1.5)),
  /** x humidité, y niveau d'eau (m), z neige, w pluie */
  sol: uniform(new Vector4(0.2, -0.05, 0, 0)),
  /** couleurs des maisons : [joueur 1, joueur 2, adversaire 1, adversaire 2] */
  maisons: uniformArray([new Color(0.27, 0.028, 0.024), new Color(0.55, 0.39, 0.15), new Color(0.030, 0.050, 0.120), new Color(0.54, 0.50, 0.42)]),
  torches: uniform(0),
  /** netteté du disque solaire dans le ciel (0 = caché par les nuages) */
  disque: uniform(1),
  /** netteté des ombres portées lointaines (0 = lumière diffuse) */
  nette: uniform(1),
}

export interface DonneesCiel { soleil: number[]; intensite: number; couleur: number[]; horizonSoleil: number[]; horizonOppose: number[]; zenith: number[] }

export interface Ambiance {
  /** gain du soleil par rapport à la mesure du ciel */ soleil: number
  /** lumière diffuse ajoutée (ciel, rebond du sol) */ rebond: { ciel: [number, number, number]; sol: [number, number, number] }
  brume: [number, number, number, number]; brumeGain: number; brumeOmbreGain: number
  sol: [number, number, number, number]; disque: number; dore: [number, number, number]; nette: number; torches: number; vent: number; exposition: number; env: number
  teinte: { ombres: [number, number, number]; hautes: [number, number, number]; saturation: number; contraste: number }
}

export const AMBIANCES: Record<NomAmbiance, Ambiance> = {
  aube: { soleil: 1.14, rebond: { ciel: [0.25, 0.262, 0.293], sol: [0.32, 0.223, 0.138] }, dore: [1.10, 0.96, 0.74], nette: 0.85, torches: 0, disque: 1, brume: [0.0017, 0.020, 0.0026, 1.6], brumeGain: 0.50, brumeOmbreGain: 0.7, sol: [0.30, -0.030, 0, 0], vent: 0.75, exposition: 0.91, env: 0.80,
    teinte: { ombres: [0.94, 0.99, 1.08], hautes: [1.06, 1, 0.91], saturation: 1.15, contraste: 1.24 } },
  plomb: { soleil: 1, rebond: { ciel: [0.16, 0.17, 0.185], sol: [0.15, 0.125, 0.095] }, dore: [1, 1, 1], nette: 0.25, torches: 0, disque: 0, brume: [0.0017, 0.012, 0.0012, 2], brumeGain: 0.8, brumeOmbreGain: 1.0, sol: [0.62, -0.022, 0, 0], vent: 1.35, exposition: 1.28, env: 0.92,
    teinte: { ombres: [0.95, 1, 1.06], hautes: [1.02, 1, 0.97], saturation: 1.02, contraste: 1.32 } },
  pluie: { soleil: 1, rebond: { ciel: [0.17, 0.185, 0.205], sol: [0.110, 0.096, 0.080] }, dore: [1, 0.985, 0.95], nette: 0.12, torches: 0, disque: 0, brume: [0.00050, 0.012, 0.0016, 3], brumeGain: 0.31, brumeOmbreGain: 1.0, sol: [1, 0.002, 0, 1], vent: 1.5, exposition: 1.62, env: 1.02,
    teinte: { ombres: [0.93, 1, 1.08], hautes: [0.98, 1, 1.02], saturation: 1.0, contraste: 1.24 } },
  neige: { soleil: 1, rebond: { ciel: [0.16, 0.18, 0.21], sol: [0.36, 0.37, 0.4] }, dore: [1, 1, 1], nette: 0.35, torches: 0, disque: 0.12, brume: [0.0034, 0.012, 0.003, 3], brumeGain: 0.92, brumeOmbreGain: 1.05, sol: [0.45, -0.034, 1, 0], vent: 0.8, exposition: 0.92, env: 0.9,
    teinte: { ombres: [0.92, 0.99, 1.10], hautes: [1.03, 1, 0.96], saturation: 1.0, contraste: 1.26 } },
  nuit: { soleil: 4.2, rebond: { ciel: [0.020, 0.028, 0.046], sol: [0.034, 0.019, 0.008] }, dore: [1, 1, 1], nette: 0.5, torches: 16.5, disque: 0, brume: [0.0030, 0.02, 0.004, 2], brumeGain: 0.8, brumeOmbreGain: 0.9, sol: [0.5, -0.026, 0, 0], vent: 0.7, exposition: 2.1, env: 0.9,
    teinte: { ombres: [0.88, 0.98, 1.14], hautes: [1.05, 1, 0.92], saturation: 0.96, contraste: 1.14 } },
}
