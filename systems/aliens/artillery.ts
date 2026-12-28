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

const TELEGRAPH_FRAMES = 36;

export class ArtilleryAlien extends AlienEntity {
    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, bullets, gameTime, createExplosion, playSound, currentLevel } = ctx;
        const isSupreme = alien.type === AlienType.SUPREME_ARTILLERY;
        if (isSupreme) {
            checkBossPhaseTransition(alien, createExplosion, playSound, currentLevel);
        }
        const phase2 = isSupreme && alien.bossPhase === 2;
        const cdMult = getEnemyFireCooldownMultiplier(currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // Movement: Hover & Sine
        alien.pos.y = Math.min(isSupreme ? 80 : 100, alien.pos.y + alien.vy);
        alien.pos.x = alien.startX + Math.sin(gameTime * (isSupreme ? 0.003 : 0.005)) * 150;

        if (alien.pos.y < 10) return;

        // Telegraph countdown before firing heavy salvo
        if ((alien.telegraphTimer || 0) > 0) {
            alien.telegraphTimer = (alien.telegraphTimer || 0) - 1;
            if (alien.telegraphTimer <= 0) {
                alien.burstRemaining = isSupreme ? 3 : 1;
                alien.burstTimer = 0;
            }
            return;
        }

        // Firing Logic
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
                    const fanCount = 18;
                    const fanSpread = Math.PI / 1.5;
                    const startAngle = angle - fanSpread / 2;
                    const step = fanSpread / (fanCount - 1);

                    for (let i = 0; i < fanCount; i++) {
                        const a = startAngle + step * i;
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 - 6, y: alien.pos.y + alien.height },
                            width: 12, height: 12,
                            color: COLORS.enemyBulletDestructible,
                            active: true, velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed, isEnemy: true,
                            bulletType: 'DESTRUCTIBLE', variant: 'ENEMY_DESTRUCTIBLE', damage: 15
                        });
                    }
                    alien.burstRemaining = (alien.burstRemaining || 0) - 1;
                    // Phase 2 cadence cap +25% (90 -> 72)
                    alien.burstTimer = phase2 ? 72 : 90;
                    if (phase2) {
                        [-2.5, 2.5].forEach(vx => {
                            bullets.push({
                                id: nextEntityId(),
                                pos: { x: alien.pos.x + (vx < 0 ? 10 : alien.width - 10), y: alien.pos.y + alien.height / 2 },
                                width: 10, height: 10,
                                color: COLORS.enemyBulletFast,
                                active: true, velocity: 3.5 * bulletMult, vx, isEnemy: true,
                                bulletType: 'FAST', variant: 'ENEMY_FAST', damage: 12
                            });
                        });
                    }
                } else {
                    // Post-L2 ARTILLERY: 5 destructible bullets in a 60° (PI/3) fan, speed 2.4
                    const speed = 2.4 * bulletMult;
                    const fanCount = 5;
                    const fanSpread = Math.PI / 3; // 60 degrees
                    const startAngle = angle - fanSpread / 2;
                    const step = fanSpread / (fanCount - 1);

                    for (let i = 0; i < fanCount; i++) {
                        const a = startAngle + step * i;
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 - 6, y: alien.pos.y + alien.height },
                            width: 12, height: 12,
                            color: COLORS.enemyBulletDestructible,
                            active: true, velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed, isEnemy: true,
                            bulletType: 'DESTRUCTIBLE', variant: 'ENEMY_DESTRUCTIBLE', damage: 15
                        });
                    }
                    alien.burstRemaining = 0;
                    alien.burstTimer = 0;
                }
                playSound('SHOOT');
            }
        } else {
            alien.burstTimer = (alien.burstTimer || 0) - 1;
            const cooldown = isSupreme ? 300 : Math.round(210 * cdMult);
            if (alien.burstTimer <= -cooldown) {
                alien.telegraphTimer = TELEGRAPH_FRAMES;
                alien.telegraphColor = '#f97316';
            }
        }

        // SUPREME SPECIAL: Heavy Cannon Support
        if (isSupreme && gameTime % 240 === 0) {
            bullets.push({
                id: nextEntityId(),
                pos: { x: alien.pos.x + alien.width / 2 - 5, y: alien.pos.y + alien.height },
                width: 10, height: 20,
                color: COLORS.enemyBulletHeavy,
                active: true, velocity: 3.8 * bulletMult, vx: 0, isEnemy: true,
                bulletType: 'HEAVY', variant: 'ENEMY_HEAVY', damage: 18
            });
            createExplosion(alien.pos.x + alien.width / 2, alien.pos.y + alien.height, COLORS.enemyBulletHeavy, 'SMALL');
        }
    }
}
