import type { Prisma } from '../../../generated/prisma/client';
import { linkAnalysis } from './analysis-link';

const monstera = { commonName: 'Swiss cheese plant', scientificName: 'Monstera deliciosa', confidence: 0.9 };
const pothos = { commonName: 'Golden pothos', scientificName: 'Epipremnum aureum', confidence: 0.4 };

interface Row {
  id: string;
  userId: string;
  photoId: string | null;
  chosenIndex: number | null;
  candidates: unknown;
}

/**
 * A stand-in for the database, for the calls linkAnalysis may make on `tx.analysis`: findUnique,
 * findUniqueOrThrow, findFirst, update and updateMany, with equality filters only (null matches null).
 * Like Postgres, a call looks at the row and changes it in one step (updateMany is a compare-and-set),
 * and like a real round trip every call waits a moment first, so two requests at once can interleave:
 * a "read, check, then write" version links the same analysis twice here. The real database is checked
 * by test/analysis-link.e2e-spec.ts (CI).
 */
function fakeDb(initial: Row[]) {
  const rows = initial.map((row) => ({ ...row }));
  const wait = () => new Promise<void>((resolve) => setImmediate(resolve));
  const matching = (where: Record<string, unknown>) =>
    rows.filter((row) =>
      Object.entries(where).every(([key, value]) => {
        if (value !== null && typeof value === 'object') throw new Error(`The fake does not support the filter on "${key}"`);
        return (row as unknown as Record<string, unknown>)[key] === value;
      }),
    );
  const analysis = {
    async findUnique({ where }: { where: Record<string, unknown> }) {
      await wait();
      return matching(where)[0] ? { ...matching(where)[0] } : null;
    },
    async findFirst({ where }: { where: Record<string, unknown> }) {
      await wait();
      return matching(where)[0] ? { ...matching(where)[0] } : null;
    },
    async findUniqueOrThrow(args: { where: Record<string, unknown> }) {
      const found = await analysis.findUnique(args);
      if (!found) throw new Error('No analysis found');
      return found;
    },
    async updateMany({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) {
      await wait();
      const found = matching(where); // looked at and changed with no wait in between
      for (const row of found) Object.assign(row, data);
      return { count: found.length };
    },
    async update({ where, data }: { where: Record<string, unknown>; data: Partial<Row> }) {
      await wait();
      const [row] = matching(where);
      if (!row) throw new Error('No analysis found');
      Object.assign(row, data);
      return { ...row };
    },
  };
  return { rows, tx: { analysis } as unknown as Pick<Prisma.TransactionClient, 'analysis'> };
}

const unlinked = (overrides: Partial<Row> = {}): Row => ({
  id: 'analysis-1',
  userId: 'ann',
  photoId: null,
  chosenIndex: null,
  candidates: [monstera, pothos],
  ...overrides,
});
const link = (db: ReturnType<typeof fakeDb>, overrides: Partial<Parameters<typeof linkAnalysis>[1]> = {}) =>
  linkAnalysis(db.tx, { userId: 'ann', analysisId: 'analysis-1', photoId: 'photo-1', chosenIndex: 0, ...overrides });

describe('linkAnalysis', () => {
  it('links your own unlinked analysis to the photo, saves the pick and returns what it was saved with', async () => {
    const db = fakeDb([unlinked()]);

    await expect(link(db, { chosenIndex: 1 })).resolves.toEqual({ candidates: [monstera, pothos], chosenIndex: 1 });

    expect(db.rows[0]).toMatchObject({ photoId: 'photo-1', chosenIndex: 1 });
  });

  it('saves "typed by hand" (no pick) as null', async () => {
    const db = fakeDb([unlinked()]);

    await expect(link(db, { chosenIndex: null })).resolves.toEqual({ candidates: [monstera, pothos], chosenIndex: null });

    expect(db.rows[0]).toMatchObject({ photoId: 'photo-1', chosenIndex: null });
  });

  it('links an analysis with a pick that points at no candidate, and saves the pick as null', async () => {
    const db = fakeDb([unlinked({ candidates: [monstera] })]);

    await expect(link(db, { chosenIndex: 2 })).resolves.toEqual({ candidates: [monstera], chosenIndex: null });

    expect(db.rows[0]).toMatchObject({ photoId: 'photo-1', chosenIndex: null });
  });

  it('links an analysis that has no candidates (a plant that was not identified), with no pick', async () => {
    const db = fakeDb([unlinked({ candidates: [] })]);

    await expect(link(db, { chosenIndex: 0 })).resolves.toEqual({ candidates: [], chosenIndex: null });

    expect(db.rows[0]?.photoId).toBe('photo-1');
  });

  it("does not link someone else's analysis, and changes nothing", async () => {
    const db = fakeDb([unlinked({ userId: 'bob' })]);

    await expect(link(db)).resolves.toBeNull();

    expect(db.rows[0]).toMatchObject({ photoId: null, chosenIndex: null });
  });

  it('gives null for an id that does not exist, and does not touch other analyses', async () => {
    const db = fakeDb([unlinked({ id: 'analysis-2' })]);

    await expect(link(db, { analysisId: 'analysis-1' })).resolves.toBeNull();

    expect(db.rows[0]).toMatchObject({ photoId: null });
  });

  it('does not link an analysis that is already linked, and keeps its photo and its pick', async () => {
    const db = fakeDb([unlinked({ photoId: 'photo-0', chosenIndex: 1 })]);

    await expect(link(db, { photoId: 'photo-1', chosenIndex: 0 })).resolves.toBeNull();

    expect(db.rows[0]).toMatchObject({ photoId: 'photo-0', chosenIndex: 1 });
  });

  it('links only the analysis it was asked for', async () => {
    const db = fakeDb([unlinked(), unlinked({ id: 'analysis-2' })]);

    await link(db);

    expect(db.rows.map((row) => row.photoId)).toEqual(['photo-1', null]);
  });

  it('gives the analysis to exactly one of two requests that arrive at the same time', async () => {
    const db = fakeDb([unlinked()]);

    const results = await Promise.all([
      link(db, { photoId: 'photo-a', chosenIndex: 0 }),
      link(db, { photoId: 'photo-b', chosenIndex: 1 }),
    ]);

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    const winner = results[0] ? { photoId: 'photo-a', chosenIndex: 0 } : { photoId: 'photo-b', chosenIndex: 1 };
    expect(db.rows[0]).toMatchObject(winner); // the row has the winner's photo and pick, not a mix
  });

  it('gives it to exactly one of many requests at once', async () => {
    const db = fakeDb([unlinked()]);

    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => link(db, { photoId: `photo-${i}`, chosenIndex: null })));

    expect(results.filter((result) => result !== null)).toHaveLength(1);
  });
});
