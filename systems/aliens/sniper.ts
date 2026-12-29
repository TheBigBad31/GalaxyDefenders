import { nextEntityId } from '../../utils/id';

import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import {
    COLORS,
    SNIPER_AIM_DURATION,
    SNIPER_LOCK_DURATION,
    SNIPER_COOLDOWN,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';
import { AlienEntity } from './entity';
import { isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

export class SniperAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (!this.sniperPhase) {
            this.sniperPhase = 'AIMING';
            this.sniperTimer = SNIPER_AIM_DURATION;
        }
    }

    update(ctx: AlienUpdateContext) {
        const { player, bullets, createExplosion, playSound, currentLevel } = ctx;

        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Fallback movement: Patrol top area
            const prevX = this.pos.x;
            const t = (ctx.gameTime + this.timeOffset) * 0.02;
            this.pos.x = this.startX + Math.sin(t * 0.2) * 30;
            if (this.pos.y < 120) this.pos.y += this.vy;
            this.vx = this.pos.x - prevX;
            this.headingAngle = Math.PI * 0.5;
        }

        if (!isAlienOnScreenForFire(this)) return;

        // SNIPER STATE MACHINE (Aim 110f -> Lock 40f -> Cooldown 170f * cdMult)
        if (this.sniperPhase === 'AIMING') {
            const centerX = this.pos.x + this.width / 2;
            const centerY = this.pos.y + this.height;
            const targetX = player.pos.x + player.width / 2;
            const targetY = player.pos.y + player.height / 2;
            this.aimAngle = Math.atan2(targetY - centerY, targetX - centerX);

            if (this.sniperTimer) this.sniperTimer--;
            if (this.sniperTimer !== undefined && this.sniperTimer <= 0) {
                this.sniperPhase = 'LOCKED';
                this.sniperTimer = SNIPER_LOCK_DURATION;
                playSound('SHIELD');
            }
        } else if (this.sniperPhase === 'LOCKED') {
            if (this.sniperTimer) this.sniperTimer--;
            if (this.sniperTimer !== undefined && this.sniperTimer <= 0) {
                this.sniperPhase = 'COOLDOWN';
                this.sniperTimer = Math.round(SNIPER_COOLDOWN * getEnemyFireCooldownMultiplier(currentLevel));

                const centerX = this.pos.x + this.width / 2;
                const centerY = this.pos.y + this.height;
                const speed = 11.0 * getEnemyBulletSpeedMultiplier(currentLevel);
                const vx = Math.cos(this.aimAngle || 0) * speed;
                const vy = Math.sin(this.aimAngle || 0) * speed;

                bullets.push({
                    id: nextEntityId(),
                    pos: { x: centerX - 2, y: centerY },
                    width: 4, height: 16,
                    color: COLORS.enemyBulletSniper,
                    active: true, velocity: vy, vx: vx, isEnemy: true,
                    bulletType: 'FAST', variant: 'ENEMY_SNIPER', damage: 25
                });
                createExplosion(centerX, centerY, COLORS.enemyBulletSniper, 'SMALL');
                playSound('SHOOT');
            }
        } else if (this.sniperPhase === 'COOLDOWN') {
            if (this.sniperTimer) this.sniperTimer--;
            if (this.sniperTimer !== undefined && this.sniperTimer <= 0) {
                this.sniperPhase = 'AIMING';
                this.sniperTimer = SNIPER_AIM_DURATION;
            }
        }
    }
}
