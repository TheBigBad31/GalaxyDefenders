import { AlienEntity } from './entity';
import { nextEntityId } from '../../utils/id';
import { AlienUpdateContext } from './types';
import { Alien, AlienType } from '../../types';
import {
    COLORS,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';
import { checkBossPhaseTransition } from './bossPhase';
import { isModuleActive } from './bossModules';
import { isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

const TELEGRAPH_FRAMES = 36;

export class ArtilleryAlien extends AlienEntity {
    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, bullets, gameTime, createExplosion, playSound, currentLevel } = ctx;
        const isSupreme = alien.type === AlienType.SUPREME_ARTILLERY;
        if (isSupreme) {
            checkBossPhaseTransition(alien, createExplosion, playSound, currentLevel);
        }
        const phase = isSupreme ? (alien.bossPhase ?? 1) : 1;
        const cdMult = getEnemyFireCooldownMultiplier(currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // Movement: Parametric path for non-supreme anchors; boss hover & sine for Supreme Artillery
        if (!isSupreme && this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
            if (!isAlienOnScreenForFire(alien)) return;
        } else {
            const speedMult = phase === 3 ? 1.45 : phase === 2 ? 1.25 : 1.0;
            alien.pos.y = Math.min(isSupreme ? 80 : 100, alien.pos.y + alien.vy);
            const prevX = alien.pos.x;
            alien.pos.x = alien.startX + Math.sin(gameTime * (isSupreme ? 0.003 : 0.005) * speedMult) * 150;
            alien.vx = alien.pos.x - prevX;
            alien.headingAngle = Math.PI * 0.5;
            if (alien.pos.y < 10) return;
        }

        // Telegraph countdown before firing heavy salvo
        if ((alien.telegraphTimer || 0) > 0) {
            alien.telegraphTimer = (alien.telegraphTimer || 0) - 1;
            if (alien.telegraphTimer <= 0) {
                alien.burstRemaining = isSupreme ? 3 : 1;
                alien.burstTimer = 0;
            }
            return;
        }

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

                if (isSupreme) {
                    const speed = 2.5 * bulletMult;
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
                                damage: 15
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
                    alien.burstTimer = phase === 3 ? 55 : phase === 2 ? 72 : 90;

                    // Phase 2+: Cross-fire side shots coupled to cannons
                    if (phase >= 2) {
                        if (leftCannonActive) {
                            bullets.push({
                                id: nextEntityId(),
                                pos: { x: alien.pos.x + 10, y: alien.pos.y + alien.height / 2 },
                                width: 10,
                                height: 10,
                                color: COLORS.enemyBulletFast,
                                active: true,
                                velocity: 3.5 * bulletMult,
                                vx: -2.5,
                                isEnemy: true,
                                bulletType: 'FAST',
                                variant: 'ENEMY_FAST',
                                damage: 12
                            });
                        }
                        if (rightCannonActive) {
                            bullets.push({
                                id: nextEntityId(),
                                pos: { x: alien.pos.x + alien.width - 10, y: alien.pos.y + alien.height / 2 },
                                width: 10,
                                height: 10,
                                color: COLORS.enemyBulletFast,
                                active: true,
                                velocity: 3.5 * bulletMult,
                                vx: 2.5,
                                isEnemy: true,
                                bulletType: 'FAST',
                                variant: 'ENEMY_FAST',
                                damage: 12
                            });
                        }
                    }
                } else {
                    // Post-L2 ARTILLERY: 5 destructible bullets in a 60° (PI/3) fan, coupled to cannon-l & cannon-r
                    const speed = 2.4 * bulletMult;
                    const fanCount = 5;
                    const fanSpread = Math.PI / 3;
                    const startAngle = angle - fanSpread / 2;
                    const step = fanSpread / (fanCount - 1);

                    for (let i = 0; i < fanCount; i++) {
                        if (i < 2 && !leftCannonActive) continue;
                        if (i > 2 && !rightCannonActive) continue;
                        if (i === 2 && !leftCannonActive && !rightCannonActive) continue;
                        const a = startAngle + step * i;
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 - 6, y: alien.pos.y + alien.height },
                            width: 12,
                            height: 12,
                            color: COLORS.enemyBulletDestructible,
                            active: true,
                            velocity: Math.sin(a) * speed,
                            vx: Math.cos(a) * speed,
                            isEnemy: true,
                            bulletType: 'DESTRUCTIBLE',
                            variant: 'ENEMY_DESTRUCTIBLE',
                            damage: 15
                        });
                    }
                    alien.burstRemaining = 0;
                    alien.burstTimer = 0;
                }
                playSound('SHOOT');
            }
        } else {
            alien.burstTimer = (alien.burstTimer || 0) - 1;
            const cooldown = isSupreme
                ? (phase === 3 ? 240 : phase === 2 ? 300 : 360)
                : Math.round(210 * cdMult);
            if (alien.burstTimer <= -cooldown) {
                alien.telegraphTimer = TELEGRAPH_FRAMES;
                alien.telegraphColor = '#f97316';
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
                    color: COLORS.enemyBulletHeavy,
                    active: true,
                    velocity: Math.sin(a) * 3.8 * bulletMult,
                    vx: Math.cos(a) * 3.8 * bulletMult,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'ENEMY_HEAVY',
                    damage: 18
                });
            }
            createExplosion(cx, cy, COLORS.enemyBulletHeavy, 'SMALL');
        }

        // Phase 3: Aimed 5x BOSS cone (readable #FFFFFF core) every 110f
        if (phase === 3 && gameTime % 110 === 0) {
            const baseAngle = Math.atan2(
                player.pos.y + player.height / 2 - cy,
                player.pos.x + player.width / 2 - cx
            );
            const coneSpeed = 3.1 * bulletMult;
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
                    damage: 22
                });
            }
            playSound('SHOOT');
        }
    }
}
