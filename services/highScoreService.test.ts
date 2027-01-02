import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    highScoreService,
    HIGHSCORES_STORAGE_KEY,
    HIGHSCORES_SCHEMA_VERSION,
} from './highScoreService';

function createMockStorage(): Storage {
    const store = new Map<string, string>();
    return {
        get length() {
            return store.size;
        },
        clear: () => store.clear(),
        getItem: (key: string) => store.get(key) ?? null,
        key: (index: number) => Array.from(store.keys())[index] ?? null,
        removeItem: (key: string) => {
            store.delete(key);
        },
        setItem: (key: string, value: string) => {
            store.set(key, String(value));
        },
    };
}

describe('highScoreService', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', createMockStorage());
        highScoreService.clearAll();
    });

    it('sorts Top 10 descending by score and caps at 10 entries', () => {
        for (let i = 1; i <= 12; i++) {
            highScoreService.recordScore({
                score: i * 1000,
                level: i,
                shipId: 'VIPER',
                pilotName: `Pilot ${i}`,
                pilotId: `pilot_${i}`,
                maxCombo: i % 8 + 1,
                date: `2026-11-14T12:00:${String(i).padStart(2, '0')}Z`,
            });
        }

        const top10 = highScoreService.getTop10();
        expect(top10).toHaveLength(10);
        expect(top10[0].score).toBe(12000);
        expect(top10[0].pilotName).toBe('Pilot 12');
        expect(top10[9].score).toBe(3000);
    });

    it('tracks bestByShip independently for each ship and returns record flags', () => {
        const first = highScoreService.recordScore({
            score: 5000,
            level: 3,
            shipId: 'VIPER',
            pilotName: 'GUEST PILOT',
            pilotId: 'guest_pilot',
        });
        expect(first.isNewGlobalRecord).toBe(true);
        expect(first.isNewShipRecord).toBe(true);
        expect(first.rank).toBe(1);

        const secondShip = highScoreService.recordScore({
            score: 3000,
            level: 2,
            shipId: 'TITAN',
            pilotName: 'Sébastien',
            pilotId: 'google_123',
            maxCombo: 4,
        });
        expect(secondShip.isNewGlobalRecord).toBe(false);
        expect(secondShip.isNewShipRecord).toBe(true);
        expect(secondShip.rank).toBe(2);

        expect(highScoreService.getBestScore('VIPER')).toBe(5000);
        expect(highScoreService.getBestScore('TITAN')).toBe(3000);
        expect(highScoreService.getBestForShip('TITAN')?.pilotName).toBe('Sébastien');
        expect(highScoreService.getBestForShip('PHANTOM')).toBeNull();
    });

    it('falls back safely when localStorage contains invalid JSON or wrong schema version', () => {
        localStorage.setItem(HIGHSCORES_STORAGE_KEY, '{corrupted-json');
        expect(highScoreService.getTop10()).toEqual([]);
        expect(highScoreService.getBestScore('VIPER')).toBe(0);

        localStorage.setItem(
            HIGHSCORES_STORAGE_KEY,
            JSON.stringify({ version: HIGHSCORES_SCHEMA_VERSION + 99, top10: [{ score: 9999 }] })
        );
        expect(highScoreService.getTop10()).toEqual([]);

        const res = highScoreService.recordScore({
            score: 1500,
            level: 1,
            shipId: 'VIPER',
            pilotName: 'GUEST PILOT',
            pilotId: 'guest_pilot',
        });
        expect(res.isNewGlobalRecord).toBe(true);
        expect(highScoreService.getTop10()).toHaveLength(1);
    });

    it('does not record zero or negative scores', () => {
        const res = highScoreService.recordScore({
            score: 0,
            level: 1,
            shipId: 'VIPER',
            pilotName: 'GUEST PILOT',
            pilotId: 'guest_pilot',
        });
        expect(res.isNewGlobalRecord).toBe(false);
        expect(res.isNewShipRecord).toBe(false);
        expect(res.rank).toBeNull();
        expect(highScoreService.getTop10()).toEqual([]);
    });

    it('fetchLeaderboard returns online scores when API succeeds', async () => {
        const remoteEntry = {
            score: 42000,
            level: 6,
            shipId: 'PHANTOM',
            pilotName: 'ACE',
            pilotId: 'google_999',
            maxCombo: 9,
            date: '2027-01-02T00:00:00.000Z',
        };
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    source: 'online',
                    mode: 'arcade',
                    top10: [remoteEntry],
                    bestByShip: { PHANTOM: remoteEntry },
                }),
            })
        );

        const result = await highScoreService.fetchLeaderboard('arcade');
        expect(result.source).toBe('online');
        expect(result.top10).toHaveLength(1);
        expect(result.top10[0].score).toBe(42000);
        vi.unstubAllGlobals();
        vi.stubGlobal('localStorage', createMockStorage());
    });

    it('fetchLeaderboard falls back transparently to localStorage when API fails', async () => {
        highScoreService.recordScore({
            score: 8800,
            level: 4,
            shipId: 'VIPER',
            pilotName: 'LOCAL HERO',
            pilotId: 'google_111',
            maxCombo: 5,
        });

        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')));
        const networkFallback = await highScoreService.fetchLeaderboard('arcade');
        expect(networkFallback.source).toBe('local');
        expect(networkFallback.top10).toHaveLength(1);
        expect(networkFallback.top10[0].score).toBe(8800);

        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: false,
                status: 503,
                json: async () => ({ error: 'leaderboard_db_not_configured' }),
            })
        );
        const httpFallback = await highScoreService.fetchLeaderboard('arcade');
        expect(httpFallback.source).toBe('local');
        expect(httpFallback.top10[0].pilotName).toBe('LOCAL HERO');
    });

    it('submitOnlineScore posts for authenticated pilots and skips guests', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
        vi.stubGlobal('fetch', fetchMock);

        const guestRes = await highScoreService.submitOnlineScore({
            score: 5000,
            level: 2,
            shipId: 'VIPER',
            pilotName: 'GUEST PILOT',
            pilotId: 'guest_pilot',
            isGuest: true,
        });
        expect(guestRes.submitted).toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();

        const authRes = await highScoreService.submitOnlineScore({
            score: 12500,
            level: 5,
            shipId: 'TITAN',
            pilotName: 'SÉBASTIEN',
            pilotId: 'google_42',
            maxCombo: 7,
            isGuest: false,
        });
        expect(authRes.submitted).toBe(true);
        expect(authRes.source).toBe('online');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
