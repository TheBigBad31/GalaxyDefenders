export type LeaderboardMode = 'arcade' | 'boss_rush';

export interface LeaderboardEntry {
    score: number;
    level: number;
    shipId: string;
    pilotName: string;
    pilotId: string;
    maxCombo: number;
    mode: LeaderboardMode;
    date: string;
}

export interface ShipBestRecord {
    score: number;
    level: number;
    pilotName: string;
    pilotId: string;
    maxCombo: number;
    mode: LeaderboardMode;
    date: string;
}

const MAX_SCORE = 50_000_000;
const MAX_LEVEL = 100;
const MAX_COMBO = 999;
const MAX_TOP_SCORES = 10;
const SHIP_ID_REGEX = /^[A-Z0-9_-]{1,24}$/;

export function normalizeMode(raw: unknown): LeaderboardMode {
    return raw === 'boss_rush' ? 'boss_rush' : 'arcade';
}

export function sanitizePilotName(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    // Strip control characters and collapse whitespace
    return raw
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 24);
}

export function sanitizeShipId(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const cleaned = raw.trim().toUpperCase();
    return SHIP_ID_REGEX.test(cleaned) ? cleaned : '';
}

export function validateLeaderboardPayload(
    raw: unknown
): { ok: true; entry: LeaderboardEntry } | { ok: false; error: string } {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, error: 'Invalid JSON body' };
    }

    const body = raw as Record<string, unknown>;
    const score = body.score;
    const level = body.level;
    const maxCombo = body.maxCombo ?? 1;

    if (typeof score !== 'number' || !Number.isFinite(score) || score < 1 || score > MAX_SCORE) {
        return { ok: false, error: `score must be a finite number between 1 and ${MAX_SCORE}` };
    }
    if (typeof level !== 'number' || !Number.isFinite(level) || level < 1 || level > MAX_LEVEL) {
        return { ok: false, error: `level must be a finite number between 1 and ${MAX_LEVEL}` };
    }
    if (typeof maxCombo !== 'number' || !Number.isFinite(maxCombo) || maxCombo < 1 || maxCombo > MAX_COMBO) {
        return { ok: false, error: `maxCombo must be a finite number between 1 and ${MAX_COMBO}` };
    }

    const shipId = sanitizeShipId(body.shipId);
    if (!shipId) {
        return { ok: false, error: 'shipId is invalid' };
    }

    const pilotName = sanitizePilotName(body.pilotName);
    if (!pilotName) {
        return { ok: false, error: 'pilotName is required' };
    }

    const pilotId =
        typeof body.pilotId === 'string'
            ? body.pilotId.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 128)
            : '';
    if (!pilotId) {
        return { ok: false, error: 'pilotId is required' };
    }

    const mode = normalizeMode(body.mode);
    const parsedDate =
        typeof body.date === 'string' && !Number.isNaN(Date.parse(body.date))
            ? new Date(body.date).toISOString()
            : new Date().toISOString();

    return {
        ok: true,
        entry: {
            score: Math.floor(score),
            level: Math.floor(level),
            shipId,
            pilotName,
            pilotId,
            maxCombo: Math.floor(maxCombo),
            mode,
            date: parsedDate,
        },
    };
}

interface SqlResult {
    rows?: Record<string, unknown>[];
}

function getNeonHttpEndpoint(databaseUrl: string): string {
    const parsed = new URL(databaseUrl);
    return `https://${parsed.hostname}/sql`;
}

async function runSql(databaseUrl: string, query: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
    const endpoint = getNeonHttpEndpoint(databaseUrl);
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Neon-Connection-String': databaseUrl,
        },
        body: JSON.stringify({ query, params }),
    });

    if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`Neon SQL error (${response.status}): ${text.slice(0, 200)}`);
    }

    const data = (await response.json()) as SqlResult;
    return Array.isArray(data.rows) ? data.rows : [];
}

let schemaReady = false;

async function ensureSchema(databaseUrl: string): Promise<void> {
    if (schemaReady) return;
    await runSql(
        databaseUrl,
        `CREATE TABLE IF NOT EXISTS leaderboard_scores (
            id BIGSERIAL PRIMARY KEY,
            score INTEGER NOT NULL CHECK (score >= 1 AND score <= ${MAX_SCORE}),
            level INTEGER NOT NULL CHECK (level >= 1 AND level <= ${MAX_LEVEL}),
            ship_id VARCHAR(24) NOT NULL,
            pilot_name VARCHAR(24) NOT NULL,
            pilot_id VARCHAR(128) NOT NULL,
            max_combo INTEGER NOT NULL DEFAULT 1 CHECK (max_combo >= 1 AND max_combo <= ${MAX_COMBO}),
            mode VARCHAR(16) NOT NULL DEFAULT 'arcade',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );`
    );
    await runSql(
        databaseUrl,
        `CREATE INDEX IF NOT EXISTS idx_leaderboard_mode_score
         ON leaderboard_scores (mode, score DESC, level DESC, created_at DESC);`
    );
    schemaReady = true;
}

function mapRow(row: Record<string, unknown>): LeaderboardEntry {
    return {
        score: Number(row.score ?? 0),
        level: Number(row.level ?? 1),
        shipId: String(row.ship_id ?? 'VIPER'),
        pilotName: String(row.pilot_name ?? 'PILOT'),
        pilotId: String(row.pilot_id ?? 'unknown'),
        maxCombo: Number(row.max_combo ?? 1),
        mode: normalizeMode(row.mode),
        date: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
    };
}

async function fetchLeaderboardData(databaseUrl: string, mode: LeaderboardMode) {
    const topRows = await runSql(
        databaseUrl,
        `SELECT score, level, ship_id, pilot_name, pilot_id, max_combo, mode, created_at
         FROM leaderboard_scores
         WHERE mode = $1
         ORDER BY score DESC, level DESC, created_at DESC
         LIMIT ${MAX_TOP_SCORES};`,
        [mode]
    );

    const bestShipRows = await runSql(
        databaseUrl,
        `SELECT DISTINCT ON (ship_id)
                score, level, ship_id, pilot_name, pilot_id, max_combo, mode, created_at
         FROM leaderboard_scores
         WHERE mode = $1
         ORDER BY ship_id, score DESC, level DESC, created_at DESC;`,
        [mode]
    );

    const top10 = topRows.map(mapRow);
    const bestByShip: Record<string, ShipBestRecord> = {};
    for (const row of bestShipRows) {
        const entry = mapRow(row);
        bestByShip[entry.shipId] = {
            score: entry.score,
            level: entry.level,
            pilotName: entry.pilotName,
            pilotId: entry.pilotId,
            maxCombo: entry.maxCombo,
            mode: entry.mode,
            date: entry.date,
        };
    }

    return { top10, bestByShip };
}

interface ApiRequest {
    method?: string;
    query?: Record<string, string | string[] | undefined>;
    body?: unknown;
}

interface ApiResponse {
    status: (code: number) => ApiResponse;
    json: (payload: unknown) => void;
    setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');

    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl) {
        res.status(503).json({
            source: 'offline',
            error: 'leaderboard_db_not_configured',
            message: 'DATABASE_URL is not configured. Using localStorage fallback.',
        });
        return;
    }

    const method = (req.method || 'GET').toUpperCase();

    try {
        await ensureSchema(databaseUrl);

        if (method === 'GET') {
            const modeParam = Array.isArray(req.query?.mode) ? req.query?.mode[0] : req.query?.mode;
            const mode = normalizeMode(modeParam);
            const data = await fetchLeaderboardData(databaseUrl, mode);
            res.status(200).json({
                source: 'online',
                mode,
                top10: data.top10,
                bestByShip: data.bestByShip,
                updatedAt: new Date().toISOString(),
            });
            return;
        }

        if (method === 'POST') {
            let parsedBody = req.body;
            if (typeof parsedBody === 'string') {
                try {
                    parsedBody = JSON.parse(parsedBody);
                } catch {
                    res.status(400).json({ ok: false, error: 'Malformed JSON body' });
                    return;
                }
            }

            const validation = validateLeaderboardPayload(parsedBody);
            if (validation.ok === false) {
                res.status(400).json({ ok: false, error: validation.error });
                return;
            }

            const { entry } = validation;
            await runSql(
                databaseUrl,
                `INSERT INTO leaderboard_scores (score, level, ship_id, pilot_name, pilot_id, max_combo, mode, created_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8);`,
                [
                    entry.score,
                    entry.level,
                    entry.shipId,
                    entry.pilotName,
                    entry.pilotId,
                    entry.maxCombo,
                    entry.mode,
                    entry.date,
                ]
            );

            const data = await fetchLeaderboardData(databaseUrl, entry.mode);
            res.status(201).json({
                ok: true,
                source: 'online',
                mode: entry.mode,
                entry,
                top10: data.top10,
                bestByShip: data.bestByShip,
            });
            return;
        }

        res.setHeader('Allow', 'GET, POST');
        res.status(405).json({ error: 'Method not allowed' });
    } catch (error) {
        console.error('[api/leaderboard] Error:', error);
        res.status(500).json({
            source: 'offline',
            error: 'leaderboard_server_error',
            message: 'Unable to access online leaderboard.',
        });
    }
}
