import { AlienEntity } from './entity';
import { nextEntityId } from '../../utils/id';
import { AlienUpdateContext } from './types';
import { Alien, AlienType } from '../../types';
import { COLORS, ALIEN_CONFIGS } from '../../constants';
import { checkBossPhaseTransition } from './bossPhase';
import { isModuleActive } from './bossModules';

export class ArtilleryAlien extends AlienEntity {
    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, bullets, gameTime, createExplosion, playSound } = ctx;
        const isSupreme = alien.type === AlienType.SUPREME_ARTILLERY;
        if (isSupreme) {
            checkBossPhaseTransition(alien, createExplosion, playSound);
        }
        const phase = isSupreme ? (alien.bossPhase ?? 1) : 1;

        // Movement: Hover & Sine scaled by phase (1.0x / 1.25x / 1.45x)
        const speedMult = phase === 3 ? 1.45 : phase === 2 ? 1.25 : 1.0;
        alien.pos.y = Math.min(isSupreme ? 80 : 100, alien.pos.y + alien.vy);
        const prevX = alien.pos.x;
        alien.pos.x = alien.startX + Math.sin(gameTime * (isSupreme ? 0.003 : 0.005) * speedMult) * 150;
        alien.vx = alien.pos.x - prevX;

        const config = ALIEN_CONFIGS[alien.type];
        const leftCannonActive = isModuleActive(alien, 'cannon-l');
        const rightCannonActive = isModuleActive(alien, 'cannon-r');

        // Firing Logic coupled to cannon-l & cannon-r
        if ((alien.burstRemaining || 0) > 0) {
            alien.burstTimer = (alien.burstTimer || 0) - 1;
            if (alien.burstTimer <= 0) {
                const pCx = player.pos.x + player.width / 2;
                const pCy = player.pos.y + player.height / 2;
                const dx = pCx - (alien.pos.x + alien.width / 2);
                const dy = pCy - (alien.pos.y + alien.height);
                const angle = Math.atan2(dy, dx);
                const speed = config.bulletSpeed || 3.5;

                if (isSupreme) {
                    const fanCount = 24;
                    const halfFan = fanCount / 2;
                    const fanSpread = Math.PI / 1.5;
                    const startAngle = angle - fanSpread / 2;
                    const step = fanSpread / fanCount;

                    const emitHalf = (fromIdx: number, toIdx: number, angleShift: number, speedScale: number) => {
                        for (let i = fromIdx; i < toIdx; i++) {
                            const a = startAngle + step * i + angleShift;
                            bullets.push({
                                id: nextEntityId(),
                                pos: { x: alien.pos.x + alien.width / 2 - 6, y: alien.pos.y + alien.height },
                                width: 12,
                                height: 12,
                                color: COLORS.enemyBulletDestructible,
                                active: true,
                                velocity: Math.sin(a) * speed * speedScale,
                                vx: Math.cos(a) * speed * speedScale,
                                isEnemy: true,
                                bulletType: 'DESTRUCTIBLE',
                                variant: 'ENEMY_DESTRUCTIBLE',
                            });
                        }
                    };

                    if (leftCannonActive) emitHalf(0, halfFan, 0, 1.0);
                    if (rightCannonActive) emitHalf(halfFan, fanCount, 0, 1.0);

                    // Phase 3: Double crossed fan
                    if (phase === 3) {
                        if (leftCannonActive) emitHalf(0, halfFan, 0.12, 0.82);
                        if (rightCannonActive) emitHalf(halfFan, fanCount, -0.12, 0.82);
                    }

                    alien.burstRemaining = (alien.burstRemaining || 0) - 1;
                    alien.burstTimer = phase === 3 ? 55 : phase === 2 ? 65 : 90;

                    // Phase 2+: Cross-fire side shots coupled to cannons
                    if (phase >= 2) {
                        if (leftCannonActive) {
                            bullets.push({
                                id: nextEntityId(),
                                pos: { x: alien.pos.x + 10, y: alien.pos.y + alien.height / 2 },
                                width: 10,
                                height: 10,
                                color: '#f43f5e',
                                active: true,
                                velocity: 3.5,
                                vx: -2.5,
                                isEnemy: true,
                                bulletType: 'FAST',
                                variant: 'ENEMY_FAST',
                            });
                        }
                        if (rightCannonActive) {
                            bullets.push({
                                id: nextEntityId(),
                                pos: { x: alien.pos.x + alien.width - 10, y: alien.pos.y + alien.height / 2 },
                                width: 10,
                                height: 10,
                                color: '#f43f5e',
                                active: true,
                                velocity: 3.5,
                                vx: 2.5,
                                isEnemy: true,
                                bulletType: 'FAST',
                                variant: 'ENEMY_FAST',
                            });
                        }
                    }
                } else {
                    // NORMAL ARTILLERY: Dual Destructible Stream coupled to cannon-l & cannon-r
                    const streams = [
                        { active: leftCannonActive, a: angle - 0.15, offset: -20 },
                        { active: rightCannonActive, a: angle + 0.15, offset: 20 },
                    ];
                    for (let i = 0; i < streams.length; i++) {
                        const s = streams[i];
                        if (!s.active) continue;
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 + s.offset - 6, y: alien.pos.y + alien.height },
                            width: 12,
                            height: 12,
                            color: COLORS.enemyBulletDestructible,
                            active: true,
                            velocity: Math.sin(s.a) * speed,
                            vx: Math.cos(s.a) * speed,
                            isEnemy: true,
                            bulletType: 'DESTRUCTIBLE',
                            variant: 'ENEMY_DESTRUCTIBLE',
                        });
                    }
                    alien.burstRemaining = (alien.burstRemaining || 0) - 1;
                    alien.burstTimer = 12;
                }
            }
        } else {
            alien.burstTimer = (alien.burstTimer || 0) - 1;
            const cooldown = isSupreme ? (phase === 3 ? 240 : phase === 2 ? 300 : 360) : 240;
            if (alien.burstTimer <= -cooldown) {
                alien.burstRemaining = isSupreme ? 3 : 8;
                alien.burstTimer = 0;
            }
        }

        if (!isSupreme) return;

        const cx = alien.pos.x + alien.width / 2;
        const cy = alien.pos.y + alien.height;

        // SUPREME SPECIAL: Central Heavy Cannon Support (CORE)
        // P1: 1x ENEMY_HEAVY (240f), P2/P3: Triple ENEMY_HEAVY (200f)
        const heavyInterval = phase >= 2 ? 200 : 240;
        if (gameTime % heavyInterval === 0) {
            const heavyAngles = phase >= 2 ? [-0.22, 0, 0.22] : [0];
            for (let i = 0; i < heavyAngles.length; i++) {
                const a = Math.PI / 2 + heavyAngles[i];
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 5, y: cy },
                    width: 10,
                    height: 20,
                    color: '#fcd34d',
                    active: true,
                    velocity: Math.sin(a) * 4.0,
                    vx: Math.cos(a) * 4.0,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'ENEMY_HEAVY',
                });
            }
            createExplosion(cx, cy, '#fcd34d', 'SMALL');
        }

        // Phase 3: Aimed 5x BOSS cone (readable #FFFFFF core) every 110f
        if (phase === 3 && gameTime % 110 === 0) {
            const baseAngle = Math.atan2(
                player.pos.y + player.height / 2 - cy,
                player.pos.x + player.width / 2 - cx
            );
            const coneSpeed = 3.1;
            for (let i = -2; i <= 2; i++) {
                const a = baseAngle + i * 0.16;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 7, y: cy },
                    width: 14,
                    height: 14,
                    color: '#ef4444',
                    active: true,
                    velocity: Math.sin(a) * coneSpeed,
                    vx: Math.cos(a) * coneSpeed,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'BOSS',
                });
            }
            playSound('SHOOT');
        }
    }
}
