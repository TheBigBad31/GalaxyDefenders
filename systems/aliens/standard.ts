import { nextEntityId } from '../../utils/id';

import { AlienUpdateContext } from './types';
import { Alien, AlienType, MovementType } from '../../types';
import {
    COLORS,
    CANVAS_WIDTH,
    BULLET_SIZE,
    PALETTES,
    CANVAS_HEIGHT,
    getEnemyBulletSpeedMultiplier,
    getEnemyFireCooldownMultiplier
} from '../../constants';
import { AlienEntity } from './entity';

// Utility helper reused within class
const applyMovement = (alien: AlienEntity, gameTime: number) => {
    let bottomLimit = CANVAS_HEIGHT - 120;
    if (alien.type === AlienType.REFLECTOR) bottomLimit = CANVAS_HEIGHT * 0.55;
    const topLimit = 45;
    const minX = 12;
    const maxX = Math.max(minX, CANVAS_WIDTH - alien.width - 12);

    const prevX = alien.pos.x;
    const t = (gameTime + alien.timeOffset) * 0.032;

    if (alien.movementType === MovementType.SINE) {
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.startX + Math.sin(t) * 105));
        alien.pos.y += alien.vy;
        alien.vx = alien.pos.x - prevX;
    } else if (alien.movementType === MovementType.ZIGZAG) {
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.startX + Math.sin(t * 1.5) * 90));
        alien.pos.y += alien.vy;
        alien.vx = alien.pos.x - prevX;
    } else if (alien.movementType === MovementType.SWOOP) {
        const swoopT = (gameTime + alien.timeOffset) * 0.030;
        // Drift startX gently toward center for flank swoops while curving dynamically
        const drift = alien.lockedVector?.x ?? 0;
        if (drift !== 0) {
            alien.startX = Math.max(minX + 60, Math.min(maxX - 60, alien.startX + drift));
        }
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.startX + Math.sin(swoopT) * 135));
        alien.pos.y += alien.vy + Math.cos(swoopT * 1.6) * 0.65;
        alien.vx = alien.pos.x - prevX;
    } else if (alien.movementType === MovementType.STRAIGHT) {
        if (alien.vx) {
            alien.pos.x += alien.vx;
            if (alien.pos.x < minX) {
                alien.pos.x = minX;
                alien.vx = Math.abs(alien.vx);
            } else if (alien.pos.x > maxX) {
                alien.pos.x = maxX;
                alien.vx = -Math.abs(alien.vx);
            }
        }
        alien.pos.y += alien.vy;
    }

    if (alien.movementType !== MovementType.CROSS_SCREEN && alien.type !== AlienType.UFO) {
        if (alien.pos.y > bottomLimit && alien.vy > 0) alien.vy = -Math.abs(alien.vy);
        if (alien.pos.y > 0 && alien.pos.y < topLimit && alien.vy < 0) alien.vy = Math.abs(alien.vy);
    }
};

export class StandardAlien extends AlienEntity {
    private fighterConeSign = 1;

    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            // Stagger initial cooldowns so squads don't fire on the exact same frame
            if (this.type === AlienType.SCOUT) this.fireCooldown = 80 + Math.floor(Math.random() * 110);
            else if (this.type === AlienType.FIGHTER) this.fireCooldown = 60 + Math.floor(Math.random() * 80);
            else if (this.type === AlienType.ASSAULT) this.fireCooldown = 70 + Math.floor(Math.random() * 70);
            else if (this.type === AlienType.REFLECTOR) this.fireCooldown = 80 + Math.floor(Math.random() * 70);
            else this.fireCooldown = 100;
        }
    }

    update(ctx: AlienUpdateContext) {
        if (this.movementType === MovementType.CROSS_SCREEN) {
            this.updateStrafer(ctx);
        } else {
            applyMovement(this, ctx.gameTime);

            if (this.type === AlienType.ASSAULT) {
                this.updateAssaultFire(ctx);
            } else {
                this.updateStandardFire(ctx);
            }
        }
    }

    private updateStrafer(ctx: AlienUpdateContext) {
        const vx = this.vx || 4.2;
        this.pos.x += vx;
        if (this.baseY !== undefined) {
            this.baseY += 0.35;
            this.pos.y = this.baseY + Math.sin((ctx.gameTime + this.timeOffset) * 0.055) * 70;
        }
        const buffer = 110;
        if (vx > 0 && this.pos.x > CANVAS_WIDTH + buffer) {
            if ((this.baseY ?? 0) > CANVAS_HEIGHT * 0.65) {
                this.active = false;
                return;
            }
            this.returnTimer = 75;
            this.vx = -Math.abs(vx);
            this.hasFired = false;
        } else if (vx < 0 && this.pos.x < -this.width - buffer) {
            if ((this.baseY ?? 0) > CANVAS_HEIGHT * 0.65) {
                this.active = false;
                return;
            }
            this.returnTimer = 75;
            this.vx = Math.abs(vx);
            this.hasFired = false;
        }
        if (!this.hasFired && this.pos.y > 0 && this.pos.y < CANVAS_HEIGHT - 120) {
            const fireX = vx > 0 ? CANVAS_WIDTH * 0.38 : CANVAS_WIDTH * 0.62;
            const alienCenterX = this.pos.x + this.width / 2;
            if (Math.abs(alienCenterX - fireX) < Math.abs(vx) * 1.5) {
                this.hasFired = true;
                const speed = 3.6 * getEnemyBulletSpeedMultiplier(ctx.currentLevel);
                ctx.bullets.push({
                    id: nextEntityId(),
                    pos: { x: alienCenterX - BULLET_SIZE.width / 2, y: this.pos.y + this.height },
                    width: BULLET_SIZE.width, height: BULLET_SIZE.height,
                    color: COLORS.enemyBullet,
                    active: true, velocity: speed, vx: 0, isEnemy: true,
                    bulletType: 'NORMAL', variant: 'ENEMY_NORMAL', damage: 10
                });
                ctx.playSound('SHOOT');
            }
        }
    }

    private updateAssaultFire(ctx: AlienUpdateContext) {
        if (this.pos.y <= 0 || this.pos.y >= CANVAS_HEIGHT - 60) return;

        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const pCx = ctx.player.pos.x + ctx.player.width / 2;
                const pCy = ctx.player.pos.y + ctx.player.height / 2;
                const dx = pCx - (this.pos.x + this.width / 2);
                const dy = pCy - (this.pos.y + this.height);
                const baseAngle = Math.atan2(dy, dx);
                const speed = 2.6 * getEnemyBulletSpeedMultiplier(ctx.currentLevel);

                const angles = [baseAngle - 0.16, baseAngle + 0.16];
                for (let i = 0; i < angles.length; i++) {
                    const a = angles[i];
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: this.pos.x + this.width / 2 - 4, y: this.pos.y + this.height },
                        width: 8, height: 16,
                        color: COLORS.enemyBulletHeavy,
                        active: true, velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed, isEnemy: true,
                        bulletType: 'HEAVY', variant: 'ENEMY_HEAVY', damage: 18
                    });
                }
                this.fireCooldown = Math.round(150 * getEnemyFireCooldownMultiplier(ctx.currentLevel));
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 120) - 1;
        if (this.fireCooldown <= 0) {
            this.telegraphTimer = 20;
            this.telegraphColor = '#fbbf24';
        }
    }

    private updateStandardFire(ctx: AlienUpdateContext) {
        if (this.pos.y <= 0 || this.pos.y >= CANVAS_HEIGHT - 60) return;

        const cdMult = getEnemyFireCooldownMultiplier(ctx.currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(ctx.currentLevel);

        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const originX = this.pos.x + this.width / 2;
                const originY = this.pos.y + this.height;

                if (this.type === AlienType.SCOUT) {
                    // Pure vertical shot (vx = 0), ENEMY_NORMAL, 2.8 px/f, dmg 10
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - BULLET_SIZE.width / 2, y: originY },
                        width: BULLET_SIZE.width, height: BULLET_SIZE.height,
                        color: COLORS.enemyBullet, active: true,
                        velocity: 2.8 * bulletMult, vx: 0, isEnemy: true,
                        bulletType: 'NORMAL', variant: 'ENEMY_NORMAL', damage: 10
                    });
                    this.fireCooldown = Math.round((150 + Math.random() * 60) * cdMult);
                } else if (this.type === AlienType.REFLECTOR) {
                    // Slow aimed galaxy orb toward player, ENEMY_GALAXY, 2.4 px/f, dmg 15
                    const pCx = ctx.player.pos.x + ctx.player.width / 2;
                    const pCy = ctx.player.pos.y + ctx.player.height / 2;
                    const angle = Math.atan2(pCy - originY, pCx - originX);
                    const speed = 2.4 * bulletMult;
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - 7, y: originY },
                        width: 14, height: 14,
                        color: PALETTES.REFLECTOR['3'], active: true,
                        velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                        isEnemy: true, bulletType: 'NORMAL', variant: 'ENEMY_GALAXY', damage: 15
                    });
                    this.fireCooldown = Math.round(160 * cdMult);
                } else {
                    // FIGHTER: straight or slight fixed cone (±0.08 rad), ENEMY_NORMAL, 3.2 px/f, dmg 10
                    const speed = 3.2 * bulletMult;
                    const coneAngle = Math.PI / 2 + this.fighterConeSign * 0.08;
                    this.fighterConeSign = -this.fighterConeSign;
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - BULLET_SIZE.width / 2, y: originY },
                        width: BULLET_SIZE.width, height: BULLET_SIZE.height,
                        color: COLORS.enemyBullet, active: true,
                        velocity: Math.sin(coneAngle) * speed, vx: Math.cos(coneAngle) * speed,
                        isEnemy: true, bulletType: 'NORMAL', variant: 'ENEMY_NORMAL', damage: 10
                    });
                    this.fireCooldown = Math.round((120 + Math.random() * 40) * cdMult);
                }
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 120) - 1;
        if (this.fireCooldown <= 0) {
            if (this.type === AlienType.REFLECTOR) {
                this.telegraphTimer = 20;
                this.telegraphColor = '#0ea5e9';
            } else {
                this.telegraphTimer = 12;
                this.telegraphColor = '#4ade80';
            }
        }
    }
}
