import type { GameState } from '../../sim/types';

export const stops = (g: GameState) => g.stops ?? 'loop';
