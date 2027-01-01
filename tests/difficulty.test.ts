import { expect, it } from 'vitest';
import { DEFAULT_SETUP, DIFFICULTY, difficultyOf, newGame } from '../src/sim/newgame';

it('makes realistic the hardest, and keeps the default balance', () => {
  expect(DIFFICULTY.realistic.risk).toBe(Math.max(...Object.values(DIFFICULTY).map((d) => d.risk)));
  expect(newGame({ ...DEFAULT_SETUP, seed: 'd' }).settings).toMatchObject({ risk: 1, cost: 1 });
});
it('names an older career by how hard it really is', () => {
  const g = newGame({ ...DEFAULT_SETUP, seed: 'd' });
  g.settings = { risk: 1, cost: 1, label: 'Realistic' };
  expect(difficultyOf(g)).toBe('Brutal');
  g.settings = { risk: 1.35, cost: 1.35, label: 'Brutal' };
  expect(difficultyOf(g)).toBe('Realistic');
});
