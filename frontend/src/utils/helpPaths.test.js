import { byDistance, distanceText, mergePairs, radiusCheck, seatDistance } from './helpPaths';

const edges = [
  { from: 'B1', to: 'A1', basis: 'done', distance: 1, offered: 2, accepted: 1, declined: 1, timeout: 0, unsolved: 0, helped: 1 },
  { from: 'B1', to: 'A1', basis: 'grade', distance: 1, offered: 1, accepted: 1, declined: 0, timeout: 0, unsolved: 1, helped: 0 },
  { from: 'D4', to: 'A1', basis: 'done', distance: 3, offered: 2, accepted: 0, declined: 1, timeout: 1, unsolved: 0, helped: 0 },
  { from: 'C3', to: 'A1', basis: 'point', distance: 2, offered: 1, accepted: 1, declined: 0, timeout: 0, unsolved: 0, helped: 1 }
];

test('seat distance is the straight-line distance', () => {
  expect(seatDistance('A1', 'C1')).toBe(2);
  expect(seatDistance('A1', 'B2')).toBe(Math.SQRT2);
  expect(distanceText(seatDistance('A1', 'C2'))).toBe('2.2');
  expect(seatDistance('A1', '')).toBe(Infinity);
});

test('merge pairs across bases, or only the chosen bases', () => {
  const all = mergePairs(edges);
  expect(all).toHaveLength(3);
  expect(all.find(p => p.from === 'B1')).toMatchObject({ offered: 3, accepted: 2, helped: 1, unsolved: 1, refused: 1 });
  expect(mergePairs(edges, ['grade'])).toEqual([{ from: 'B1', to: 'A1', distance: 1, offered: 1, accepted: 1, helped: 0, unsolved: 1, refused: 0 }]);
});

test('distance rows and radius check', () => {
  const rows = byDistance(mergePairs(edges));
  expect(rows.map(r => [r.distance, r.offered, r.rate])).toEqual([[1, 3, 67], [2, 1, 100], [3, 2, 0]]);
  expect(radiusCheck(rows, 1)).toEqual({ helpedIn: 50, offersIn: 50, rateIn: 67, rateOut: 33 });
  expect(radiusCheck(rows, 0)).toEqual({ helpedIn: 100, offersIn: 100, rateIn: 50, rateOut: null });
});
