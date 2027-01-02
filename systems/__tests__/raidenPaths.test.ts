import { describe, it, expect, vi } from 'vitest';
import { Alien, AlienType, Bullet, MovementType, Player } from '../../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../../constants';
import {
    COMBAT_ARENA_BOUNDS,
    applyEasing,
    evalCubicBezier,
    evalCubicBezierTangent,
    makeLineSegment,
    makeQuadSegment,
    mirrorSegmentX
} from '../paths';
import {
    ALL_SQUADRON_PATTERN_IDS,
    spawnSquadronPattern
} from '../formations/registry';
import { spawnDiamondEscort } from '../formations/geometric';
import { spawnCentralAnchor, spawnSniperBattery } from '../formations/anchors';
import { spawnDanmakuFlower, spawnRearAmbush } from '../formations/special';
import { spawnWaveEnemies } from '../spawning/waveManager';
import { createAlien } from '../formations/utils';
import { updateAlien } from '../aliens/manager';
import { AlienEntity } from '../aliens/entity';
import { computeTargetEnemyTilt } from '../renderer';

const makePlayer = (): Player => ({
    id: 'player',
    shipId: 'MATTEWS',
    pos: { x: CANVAS_WIDTH * 0.5 - 32, y: CANVAS_HEIGHT - 110 },
    width: 64,
    height: 64,
    color: '#ef4444',
    active: true,
    velocity: 1.0,
    beamTimer: 0,
    spreadTimer: 0,
    flameTimer: 0,
    sidewinderTimer: 0,
    beamLevel: 1,
    spreadLevel: 0,
    flameLevel: 0,
    sidewinderLevel: 0,
    missileLevel: 0,
    missileCooldown: 0,
    lean: 0,
    missileSequenceActive: false,
    missileWaveStep: 0,
    missileWaveTimer: 0,
    hp: 500,
    maxHp: 500,
    shieldEnergy: 100,
    maxShieldEnergy: 100,
    shieldRegenRate: 0.025,
    isShielding: false
});

const makeCtx = (aliens: Alien[], bullets: Bullet[] = []) => ({
    gameTime: 0,
    currentLevel: 2,
    player: makePlayer(),
    aliens,
    bullets,
    particles: [],
    playSound: vi.fn(),
    createExplosion: vi.fn()
});

describe('Parametric Path Engine (Bezier & State Machine)', () => {
    it('evaluates cubic Bezier endpoints, midpoint, tangent and mirror accurately', () => {
        const seg = {
            p0: { x: 100, y: 0 },
            p1: { x: 100, y: 200 },
            p2: { x: 500, y: 200 },
            p3: { x: 500, y: 400 },
            duration: 60
        };
        expect(evalCubicBezier(seg, 0)).toEqual({ x: 100, y: 0 });
        expect(evalCubicBezier(seg, 1)).toEqual({ x: 500, y: 400 });

        const mid = evalCubicBezier(seg, 0.5);
        expect(mid.x).toBeCloseTo(300, 4);
        expect(mid.y).toBeCloseTo(200, 4);

        const tanStart = evalCubicBezierTangent(seg, 0);
        expect(tanStart.x).toBeCloseTo(0, 4);
        expect(tanStart.y).toBeGreaterThan(0);

        const mirrored = mirrorSegmentX(seg, CANVAS_WIDTH);
        expect(mirrored.p0.x).toBe(CANVAS_WIDTH - 100);
        expect(mirrored.p3.x).toBe(CANVAS_WIDTH - 500);
    });

    it('supports line, quadratic elevation and easing helpers cleanly', () => {
        const line = makeLineSegment({ x: 0, y: 0 }, { x: 300, y: 600 }, 30);
        expect(evalCubicBezier(line, 0.5).x).toBeCloseTo(150, 4);
        expect(evalCubicBezier(line, 0.5).y).toBeCloseTo(300, 4);

        const quad = makeQuadSegment({ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, 40);
        const qMid = evalCubicBezier(quad, 0.5);
        expect(qMid.x).toBeCloseTo(150, 4);
        expect(qMid.y).toBeCloseTo(50, 4);

        expect(applyEasing(0, 'easeInOut')).toBe(0);
        expect(applyEasing(1, 'easeInOut')).toBe(1);
        expect(applyEasing(0.5, 'easeInOut')).toBeCloseTo(0.5, 4);
        expect(applyEasing(0.25, 'easeIn')).toBeLessThan(0.25);
        expect(applyEasing(0.25, 'easeOut')).toBeGreaterThan(0.25);
    });

    it('keeps legacy StandardAlien movements (SINE, ZIGZAG, SWOOP, CROSS_SCREEN) persistently active inside visible combat bounds until destroyed', () => {
        for (const mt of [MovementType.SINE, MovementType.ZIGZAG, MovementType.SWOOP, MovementType.CROSS_SCREEN]) {
            const alien = createAlien(AlienType.FIGHTER, 200, 100, 'legacy-check', 1, {
                movementType: mt,
                startX: 200,
                baseY: 140,
                vx: mt === MovementType.CROSS_SCREEN ? 5 : 0,
                vy: 4.5
            }) as AlienEntity;
            const ctx = makeCtx([alien]);
            for (let f = 0; f < 600; f++) {
                ctx.gameTime = f;
                updateAlien(alien, ctx);
            }
            expect(alien.active).toBe(true);
            const cx = alien.pos.x + alien.width * 0.5;
            const cy = alien.pos.y + alien.height * 0.5;
            expect(cx).toBeGreaterThanOrEqual(COMBAT_ARENA_BOUNDS.minX);
            expect(cx).toBeLessThanOrEqual(COMBAT_ARENA_BOUNDS.maxX);
            expect(cy).toBeGreaterThanOrEqual(COMBAT_ARENA_BOUNDS.minY);
            expect(cy).toBeLessThanOrEqual(COMBAT_ARENA_BOUNDS.maxY);
        }
    });
});

describe('20 Raiden Squadron Patterns — Choreographed Entry & Persistent Combat', () => {
    it('registers exactly 20 distinct squadron patterns', () => {
        expect(ALL_SQUADRON_PATTERN_IDS.length).toBe(20);
        expect(new Set(ALL_SQUADRON_PATTERN_IDS).size).toBe(20);
    });

    it.each(ALL_SQUADRON_PATTERN_IDS)(
        'pattern %s enters the arena, stays persistently active in ENGAGE within visible bounds, and only deactivates when destroyed',
        (patternId) => {
            const level = patternId === 'REAR_AMBUSH' || patternId === 'MINE_CURTAIN' ? 3 : 2;
            const squad = spawnSquadronPattern(patternId, level);
            expect(squad.length).toBeGreaterThan(0);
            const initialSquad = [...squad];

            const bullets: Bullet[] = [];
            const ctx = makeCtx(squad, bullets);

            const enteredArena = new Set<string>();
            const hadVelocity = new Set<string>();
            const hadHeading = new Set<string>();

            // Simulate 1400 frames (~23s): enough for all delays, entries, actions, and sustained ENGAGE combat
            const maxFrames = 1400;
            for (let f = 0; f < maxFrames; f++) {
                ctx.gameTime = f;
                for (let i = 0; i < squad.length; i++) {
                    const a = squad[i];
                    if (!a.active) continue;
                    updateAlien(a, ctx);

                    const cx = a.pos.x + a.width * 0.5;
                    const cy = a.pos.y + a.height * 0.5;
                    if (cx >= 0 && cx <= CANVAS_WIDTH && cy >= 0 && cy <= CANVAS_HEIGHT) {
                        enteredArena.add(a.id);
                    }
                    if (Math.abs(a.vx ?? 0) > 0.01 || Math.abs(a.vy) > 0.01) {
                        hadVelocity.add(a.id);
                    }
                    if (a.headingAngle !== undefined && Number.isFinite(a.headingAngle)) {
                        hadHeading.add(a.id);
                    }
                }
            }

            // Every initially spawned ship must have entered, moved with heading, stayed active in ENGAGE inside visible bounds
            for (const a of initialSquad) {
                expect(a.pathState?.patternId).toBe(patternId);
                expect(enteredArena.has(a.id)).toBe(true);
                expect(hadVelocity.has(a.id)).toBe(true);
                expect(hadHeading.has(a.id)).toBe(true);
                expect(a.active).toBe(true);
                expect(a.pathState?.phase).toBe('ENGAGE');

                const cx = a.pos.x + a.width * 0.5;
                const cy = a.pos.y + a.height * 0.5;
                expect(cx).toBeGreaterThanOrEqual(COMBAT_ARENA_BOUNDS.minX);
                expect(cx).toBeLessThanOrEqual(COMBAT_ARENA_BOUNDS.maxX);
                expect(cy).toBeGreaterThanOrEqual(COMBAT_ARENA_BOUNDS.minY);
                expect(cy).toBeLessThanOrEqual(COMBAT_ARENA_BOUNDS.maxY);

                // Destroying the alien (hp <= 0) must cleanly deactivate it to DONE
                a.hp = 0;
                updateAlien(a, ctx);
                expect(a.active).toBe(false);
                expect(a.pathState?.phase).toBe('DONE');
            }
        }
    );

    it('breaks Diamond Escort (#11) wingmen into persistent agile ENGAGE patrol when leader is destroyed', () => {
        const squad = spawnDiamondEscort(2);
        const leader = squad.find(a => a.pathState?.escortRole === 'LEADER')!;
        const wings = squad.filter(a => a.pathState?.escortRole === 'WING');
        expect(leader).toBeDefined();
        expect(wings.length).toBe(4);

        const ctx = makeCtx(squad);
        // Run until ENTER completes and ACTION begins
        for (let f = 0; f < 160; f++) {
            ctx.gameTime = f;
            for (const a of squad) if (a.active) updateAlien(a, ctx);
            if (leader.pathState?.phase === 'ACTION') break;
        }
        expect(leader.pathState?.phase).toBe('ACTION');

        // Destroy leader
        leader.hp = 0;
        leader.active = false;

        // Next update must trigger immediate wingmen breakaway -> persistent ENGAGE (never disappearing)
        ctx.gameTime++;
        for (const w of wings) updateAlien(w, ctx);
        for (const w of wings) {
            expect(w.pathState?.hasBrokenAway).toBe(true);
            expect(w.pathState?.phase).toBe('ENGAGE');
            expect(w.active).toBe(true);
        }
    });

    it('holds Central Anchor (#13) during ACTION then stays persistently engaged in the arena', () => {
        const [anchor] = spawnCentralAnchor(2, { holdDuration: 210 });
        const ctx = makeCtx([anchor]);
        let actionFrames = 0;
        for (let f = 0; f < 600 && anchor.active; f++) {
            ctx.gameTime = f;
            updateAlien(anchor, ctx);
            if (anchor.pathState?.phase === 'ACTION') actionFrames++;
        }
        expect(actionFrames).toBeGreaterThanOrEqual(180);
        expect(actionFrames).toBeLessThanOrEqual(240);
        expect(anchor.active).toBe(true);
        expect(anchor.pathState?.phase).toBe('ENGAGE');
        const cy = anchor.pos.y + anchor.height * 0.5;
        expect(cy).toBeGreaterThanOrEqual(COMBAT_ARENA_BOUNDS.minY);
        expect(cy).toBeLessThanOrEqual(COMBAT_ARENA_BOUNDS.maxY);
    });

    it('keeps Sniper Battery (#16) persistently engaged in top combat band with top edge telegraph', () => {
        const snipers = spawnSniperBattery(2, { count: 2 });
        expect(snipers.length).toBe(2);
        expect(snipers[0].entryTelegraph?.edge).toBe('top');
        expect(snipers[0].entryTelegraph?.timer).toBeGreaterThan(0);

        const ctx = makeCtx(snipers);
        for (let f = 0; f < 650; f++) {
            ctx.gameTime = f;
            for (const s of snipers) if (s.active) updateAlien(s, ctx);
        }
        for (const s of snipers) {
            expect(s.active).toBe(true);
            expect(s.pathState?.phase).toBe('ENGAGE');
            const cy = s.pos.y + s.height * 0.5;
            expect(cy).toBeGreaterThanOrEqual(COMBAT_ARENA_BOUNDS.minY);
            expect(cy).toBeLessThanOrEqual(COMBAT_ARENA_BOUNDS.maxY);
        }
    });

    it('orbits Danmaku Flower (#19) continuously through all 4 quadrants without disappearing', () => {
        const [elite] = spawnDanmakuFlower(2);
        const ctx = makeCtx([elite]);
        const cx = CANVAS_WIDTH * 0.5;
        const cy = 240;
        const quadrants = new Set<string>();

        for (let f = 0; f < 650 && elite.active; f++) {
            ctx.gameTime = f;
            updateAlien(elite, ctx);
            if (elite.pathState?.phase === 'ACTION' || elite.pathState?.phase === 'ENGAGE') {
                const ex = elite.pos.x + elite.width * 0.5;
                const ey = elite.pos.y + elite.height * 0.5;
                quadrants.add(`${ex >= cx ? 'R' : 'L'}${ey >= cy ? 'B' : 'T'}`);
            }
        }
        expect(quadrants.size).toBe(4);
        expect(elite.active).toBe(true);
        expect(elite.pathState?.phase).toBe('ENGAGE');
    });

    it('provides bottom-left / bottom-right entryTelegraph metadata for Rear Ambush (#20) and restricts it to Sectors 2+', () => {
        // Not in Sector 1
        for (let w = 1; w <= 14; w++) {
            const enemies = spawnWaveEnemies(1, w);
            expect(enemies.some(e => e.pathState?.patternId === 'REAR_AMBUSH')).toBe(false);
        }

        // Present in Sector 2+
        const sector2Patterns = new Set<string>();
        for (let w = 1; w <= 14; w++) {
            spawnWaveEnemies(2, w).forEach(e => {
                if (e.pathState) sector2Patterns.add(e.pathState.patternId);
            });
        }
        expect(sector2Patterns.has('REAR_AMBUSH')).toBe(true);

        // Telegraph edges & countdown
        const ambush = spawnRearAmbush(2, { count: 4 });
        const edges = new Set(ambush.map(a => a.entryTelegraph?.edge));
        expect(edges.has('bottom-left')).toBe(true);
        expect(edges.has('bottom-right')).toBe(true);

        const ctx = makeCtx(ambush);
        // Step through telegraph delay -> timer drops to 0 on entry
        for (let f = 0; f < 80; f++) {
            ctx.gameTime = f;
            for (const a of ambush) if (a.active) updateAlien(a, ctx);
        }
        expect(ambush[0].entryTelegraph?.timer).toBe(0);
        expect(ambush[0].pathState?.phase).not.toBe('DELAY');
    });

    it('keeps entryTelegraph inactive during baseDelay: 60 until within telegraph window (Rear Ambush & Sniper Battery)', () => {
        const ambush = spawnRearAmbush(2, { count: 4, baseDelay: 60 });
        const snipers = spawnSniperBattery(2, { count: 2, baseDelay: 60 });

        // At spawn with baseDelay: 60, delay > maxTimer so telegraph timer starts at 0
        for (const a of [...ambush, ...snipers]) {
            expect(a.entryTelegraph?.timer).toBe(0);
        }

        const ctxAmbush = makeCtx(ambush);
        // After 30 frames, still outside telegraph window (60 - 30 = 30 > 0 remaining before telegraph)
        for (let f = 0; f < 30; f++) {
            ctxAmbush.gameTime = f;
            for (const a of ambush) updateAlien(a, ctxAmbush);
        }
        expect(ambush[0].entryTelegraph?.timer).toBe(0);

        // After 35 more frames (65 total > 60), first ship is inside its 54f telegraph window
        for (let f = 30; f < 65; f++) {
            ctxAmbush.gameTime = f;
            for (const a of ambush) updateAlien(a, ctxAmbush);
        }
        expect(ambush[0].entryTelegraph?.timer).toBeGreaterThan(0);
        expect(ambush[0].entryTelegraph?.timer).toBeLessThanOrEqual(ambush[0].entryTelegraph!.maxTimer);

        // After full delay (60 + 54 = 114f), telegraph clears to 0 and ship enters
        for (let f = 65; f < 120; f++) {
            ctxAmbush.gameTime = f;
            for (const a of ambush) updateAlien(a, ctxAmbush);
        }
        expect(ambush[0].entryTelegraph?.timer).toBe(0);
        expect(ambush[0].pathState?.phase).not.toBe('DELAY');
    });

    it('choreographs all 20 squadron patterns across Sectors 1–4 in waveManager', () => {
        const seen = new Set<string>();
        for (let L = 1; L <= 4; L++) {
            for (let W = 1; W <= 14; W++) {
                const enemies = spawnWaveEnemies(L, W);
                expect(enemies.length).toBeGreaterThan(0);
                for (const e of enemies) {
                    if (e.pathState) seen.add(e.pathState.patternId);
                }
            }
        }
        for (const patternId of ALL_SQUADRON_PATTERN_IDS) {
            expect(seen.has(patternId)).toBe(true);
        }
    });

    it('orients enemy banking nose into velocity vector and dampens anchor/heavy units', () => {
        const fighterRight = createAlien(AlienType.FIGHTER, 400, 200, 'tilt', 1, { vx: 4, vy: 2 });
        const fighterLeft = createAlien(AlienType.FIGHTER, 400, 200, 'tilt', 1, { vx: -4, vy: 2 });
        const boss = createAlien(AlienType.BOSS, 400, 100, 'tilt', 1, { vx: 4, vy: 1 });
        const [anchorElite] = spawnCentralAnchor(1, { heavyType: AlienType.ELITE });
        anchorElite.vx = 4;
        anchorElite.vy = 0;

        // Downward-facing sprites need negative canvas rotation to tilt nose right (+X)
        expect(computeTargetEnemyTilt(fighterRight)).toBeLessThan(-0.15);
        expect(computeTargetEnemyTilt(fighterLeft)).toBeGreaterThan(0.15);
        expect(computeTargetEnemyTilt(boss)).toBe(0);
        expect(Math.abs(computeTargetEnemyTilt(anchorElite))).toBeLessThanOrEqual(0.06);
    });

    it('cancels BeamCorvette CHARGE cleanly when entering EXIT phase', () => {
        const corvette = createAlien(AlienType.BEAM_CORVETTE, 200, 150, 'bc', 3, {
            ufoState: 'CHARGE',
            beamTimer: 2,
            telegraphTimer: 2,
            pathState: {
                patternId: 'FLANK_TURRETS',
                phase: 'EXIT',
                delayRemaining: 0,
                enterSegments: [],
                exitSegments: [makeLineSegment({ x: 200, y: 150 }, { x: -130, y: 110 }, 60)],
                segmentIndex: 0,
                segmentFrame: 0,
                actionFrame: 0,
                isAnchor: true
            }
        });
        const bullets: Bullet[] = [];
        const ctx = makeCtx([corvette], bullets);
        updateAlien(corvette, ctx);
        expect(corvette.ufoState).toBe('PATROL');
        expect(corvette.telegraphTimer).toBe(0);
        expect(bullets.length).toBe(0);
    });
});
