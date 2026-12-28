import { AlienEntity } from './entity';
import { nextEntityId } from '../../utils/id';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    COLORS,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';

const ELITE_TELEGRAPH_FRAMES = 24;

export class EliteAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            this.fireCooldown = 70 + Math.floor(Math.random() * 40);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, bullets, currentLevel, playSound } = ctx;

        // Movement: Swoop and hold upper band
        if (alien.pos.y < 150) alien.pos.y += alien.vy;
        const t = (ctx.gameTime + alien.timeOffset) * 0.015;
        alien.pos.x = alien.startX + Math.sin(t) * 35;

        if (alien.pos.y <= 0) return;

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
                const angles = [baseAngle - 0.22, baseAngle, baseAngle + 0.22];
                for (let i = 0; i < angles.length; i++) {
                    const angle = angles[i];
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: alien.pos.x + alien.width / 2 - 4, y: alien.pos.y + alien.height },
                        width: 8, height: 16,
                        color: COLORS.enemyBulletHeavy,
                        active: true, velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                        isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_HEAVY', damage: 18
                    });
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