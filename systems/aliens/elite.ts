import { AlienEntity } from './entity';
import { nextEntityId } from '../../utils/id';
import { isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    COLORS,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';

const ELITE_TELEGRAPH_FRAMES = 24;

export class EliteAlien extends AlienEntity {
    private shotIndex = 0;

    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 70 + Math.floor(Math.random() * 40);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, bullets, currentLevel, playSound } = ctx;

        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Fallback movement: Swoop and hold upper band
            const prevX = alien.pos.x;
            if (alien.pos.y < 150) alien.pos.y += alien.vy;
            const t = (ctx.gameTime + alien.timeOffset) * 0.015;
            alien.pos.x = alien.startX + Math.sin(t) * 35;
            alien.vx = alien.pos.x - prevX;
            alien.headingAngle = Math.PI * 0.5;
        }

        if (!isAlienOnScreenForFire(alien)) return;

        // Danmaku Flower (Pattern #19) fires a structured 5-way Raiden fan / ring burst
        const isDanmakuFlower = this.pathState?.patternId === 'DANMAKU_FLOWER';

        // Telegraph 24f gold/red before 3-shot aimed fan (-0.22, 0, +0.22 rad)
        if ((alien.telegraphTimer || 0) > 0) {
            alien.telegraphTimer = (alien.telegraphTimer || 0) - 1;
            if (alien.telegraphTimer <= 0) {
                const pCx = player.pos.x + player.width / 2;
                const pCy = player.pos.y + player.height / 2;
                const dx = pCx - (alien.pos.x + alien.width / 2);
                const dy = pCy - (alien.pos.y + alien.height);
                const baseAngle = Math.atan2(dy, dx);
                const speed = 3.0 * getEnemyBulletSpeedMultiplier(currentLevel);
                const angles = isDanmakuFlower
                    ? [baseAngle - 0.42, baseAngle - 0.21, baseAngle, baseAngle + 0.21, baseAngle + 0.42]
                    : [baseAngle - 0.22, baseAngle, baseAngle + 0.22];
                const useStasisCenter = !isDanmakuFlower && this.shotIndex % 2 === 1;
                this.shotIndex++;
                for (let i = 0; i < angles.length; i++) {
                    const angle = angles[i];
                    const isCenterOrGalaxy = isDanmakuFlower ? i % 2 === 0 : i === 1;
                    if (useStasisCenter && i === 1) {
                        const stasisSpeed = speed * 0.85;
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 - 8, y: alien.pos.y + alien.height },
                            width: 16, height: 16,
                            color: COLORS.enemyBulletStasis,
                            active: true, velocity: Math.sin(angle) * stasisSpeed, vx: Math.cos(angle) * stasisSpeed,
                            isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_STASIS', lifeTime: 70, damage: 10
                        });
                    } else if (isCenterOrGalaxy) {
                        const galSpeed = speed * 0.82;
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 - 7, y: alien.pos.y + alien.height },
                            width: 14, height: 14,
                            baseWidth: 14, baseHeight: 14,
                            growthRate: 0.015, maxScale: 2.8,
                            color: '#38bdf8',
                            active: true, velocity: Math.sin(angle) * galSpeed, vx: Math.cos(angle) * galSpeed,
                            isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_GALAXY', damage: 16
                        });
                    } else {
                        bullets.push({
                            id: nextEntityId(),
                            pos: { x: alien.pos.x + alien.width / 2 - 9, y: alien.pos.y + alien.height },
                            width: 18, height: 10,
                            baseWidth: 18, baseHeight: 10,
                            growthRate: 0.008, maxScale: 1.9,
                            color: COLORS.enemyBulletPlasmaRing,
                            active: true, velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                            isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_PLASMA_RING', damage: 16
                        });
                    }
                }
                playSound('SHOOT');
                alien.fireCooldown = Math.round(130 * getEnemyFireCooldownMultiplier(currentLevel));
            }
            return;
        }

        alien.fireCooldown = (alien.fireCooldown ?? 100) - 1;
        if (alien.fireCooldown <= 0) {
            alien.telegraphTimer = ELITE_TELEGRAPH_FRAMES;
            alien.telegraphColor = '#facc15';
        }
    }
}