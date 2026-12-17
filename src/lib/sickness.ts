/**
 * Én kilde til sannhet for mappingen mellom sykdomsmeldingens "Bie-atferd"
 * og inspeksjonens "Gemytt" (temperament).
 *
 * Meldingen har fire verdier, inspeksjonen har tre. Vi mapper aggressiv→aggressiv,
 * svermetendens→urolig, og de rolige til rolig.
 */

export type SicknessBehavior = 'Normal' | 'Aggressiv' | 'Slapp/Rolig' | 'Svermetendens';
export type InspectionTemperament = 'rolig' | 'urolig' | 'aggressiv';

export function behaviorToTemperament(behavior: string): InspectionTemperament {
  switch (behavior) {
    case 'Aggressiv':
      return 'aggressiv';
    case 'Svermetendens':
      return 'urolig';
    case 'Normal':
    case 'Slapp/Rolig':
    default:
      return 'rolig';
  }
}

export function temperamentToBehavior(temperament: string): SicknessBehavior {
  switch (temperament) {
    case 'aggressiv':
      return 'Aggressiv';
    case 'urolig':
      return 'Svermetendens';
    default:
      return 'Normal';
  }
}
