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
import { COMBAT_ARENA_BOUNDS, isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

// Persistent fallback movement for standalone/non-path StandardAliens (stays in visible combat band until destroyed)
const applyLegacyMovement = (alien: AlienEntity, gameTime: number) => {
    const minX = COMBAT_ARENA_BOUNDS.minX;
    const maxX = Math.max(minX, COMBAT_ARENA_BOUNDS.maxX - alien.width);
    const minY = COMBAT_ARENA_BOUNDS.minY;
    const maxY = Math.max(minY, COMBAT_ARENA_BOUNDS.maxY - alien.height);

    const prevX = alien.pos.x;
    const prevY = alien.pos.y;
    const t = (gameTime + alien.timeOffset) * 0.032;

    if (alien.movementType === MovementType.SINE) {
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.startX + Math.sin(t) * 105));
        if (alien.pos.y < maxY * 0.72) {
            alien.pos.y += Math.max(0.6, Math.abs(alien.vy));
        } else {
            alien.pos.y = Math.max(minY, Math.min(maxY, alien.pos.y + Math.sin(t * 0.8) * 1.1));
        }
    } else if (alien.movementType === MovementType.ZIGZAG) {
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.startX + Math.sin(t * 1.5) * 90));
        if (alien.pos.y < maxY * 0.72) {
            alien.pos.y += Math.max(0.6, Math.abs(alien.vy));
        } else {
            alien.pos.y = Math.max(minY, Math.min(maxY, alien.pos.y + Math.cos(t * 1.1) * 1.2));
        }
    } else if (alien.movementType === MovementType.SWOOP) {
        const swoopT = (gameTime + alien.timeOffset) * 0.030;
        const drift = alien.lockedVector?.x ?? 0;
        if (drift !== 0) {
            alien.startX = Math.max(minX + 60, Math.min(maxX - 60, alien.startX + drift));
            if (alien.startX <= minX + 60 || alien.startX >= maxX - 60) {
                if (alien.lockedVector) alien.lockedVector.x = -drift;
            }
        }
        alien.pos.x = Math.max(minX, Math.min(maxX, alien.startX + Math.sin(swoopT) * 135));
        if (alien.pos.y < maxY * 0.78) {
            alien.pos.y += Math.max(0.7, Math.abs(alien.vy)) + Math.cos(swoopT * 1.6) * 0.5;
        } else {
            alien.pos.y = Math.max(minY, Math.min(maxY, alien.pos.y + Math.cos(swoopT * 1.4) * 1.3));
        }
    } else if (alien.movementType === MovementType.STRAIGHT) {
        if (!alien.vx) alien.vx = 1.6;
        alien.pos.x += alien.vx;
        if (alien.pos.x < minX) {
            alien.pos.x = minX;
            alien.vx = Math.abs(alien.vx);
        } else if (alien.pos.x > maxX) {
            alien.pos.x = maxX;
            alien.vx = -Math.abs(alien.vx);
        }
        alien.pos.y += alien.vy;
        if (alien.pos.y > maxY) {
            alien.pos.y = maxY;
            alien.vy = -Math.abs(alien.vy || 0.8);
        } else if (alien.pos.y < minY && alien.vy < 0) {
            alien.pos.y = minY;
            alien.vy = Math.abs(alien.vy || 0.8);
        }
    } else {
        if (alien.pos.y < maxY * 0.7) {
            alien.pos.y += Math.max(0.5, Math.abs(alien.vy));
        } else {
            alien.pos.y = Math.max(minY, Math.min(maxY, alien.pos.y + Math.sin(t) * 1.0));
        }
    }

    alien.vx = alien.pos.x - prevX;
    const dy = alien.pos.y - prevY;
    if (alien.vx * alien.vx + dy * dy > 0.0004) {
        alien.headingAngle = Math.atan2(dy, alien.vx);
    }
};

export class StandardAlien extends AlienEntity {
    private fighterConeSign = 1;

    constructor(props: Alien) {
        super(props);
        if (this.fireCooldown === undefined) {
            // Stagger initial cooldowns so squads don't fire on the exact same frame
            if (this.type === AlienType.SCOUT) this.fireCooldown = 75 + Math.floor(Math.random() * 95);
            else if (this.type === AlienType.FIGHTER) this.fireCooldown = 55 + Math.floor(Math.random() * 75);
            else if (this.type === AlienType.ASSAULT) this.fireCooldown = 65 + Math.floor(Math.random() * 65);
            else if (this.type === AlienType.REFLECTOR) this.fireCooldown = 75 + Math.floor(Math.random() * 65);
            else this.fireCooldown = 90;
        }
    }

    update(ctx: AlienUpdateContext) {
        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') {
                return;
            }
            if (this.pathState.fireMode === 'NONE') return;
            if (this.pathState.fireMode && this.pathState.fireMode !== 'DEFAULT') {
                this.updatePatternFire(ctx, this.pathState.fireMode);
                return;
            }
            if (this.type === AlienType.ASSAULT) {
                this.updateAssaultFire(ctx);
            } else {
                this.updateStandardFire(ctx);
            }
            return;
        }

        if (this.movementType === MovementType.CROSS_SCREEN) {
            this.updateStrafer(ctx);
        } else {
            applyLegacyMovement(this, ctx.gameTime);
            if (!this.active) return;

            if (this.type === AlienType.ASSAULT) {
                this.updateAssaultFire(ctx);
            } else {
                this.updateStandardFire(ctx);
            }
        }
    }

    // Persistent strafer patrolling horizontally inside visible combat bounds until destroyed
    private updateStrafer(ctx: AlienUpdateContext) {
        const minX = COMBAT_ARENA_BOUNDS.minX;
        const maxX = Math.max(minX, COMBAT_ARENA_BOUNDS.maxX - this.width);
        const minY = COMBAT_ARENA_BOUNDS.minY;
        const maxY = Math.max(minY, COMBAT_ARENA_BOUNDS.maxY - this.height);

        let vx = this.vx || 4.2;
        const prevY = this.pos.y;
        this.pos.x += vx;
        if (this.pos.x > maxX && vx > 0) {
            this.pos.x = maxX;
            vx = -Math.abs(vx);
            this.vx = vx;
            this.hasFired = false;
        } else if (this.pos.x < minX && vx < 0) {
            this.pos.x = minX;
            vx = Math.abs(vx);
            this.vx = vx;
            this.hasFired = false;
        }

        if (this.baseY !== undefined) {
            this.baseY = Math.max(minY + 35, Math.min(maxY - 35, this.baseY));
            this.pos.y = Math.max(minY, Math.min(maxY, this.baseY + Math.sin((ctx.gameTime + this.timeOffset) * 0.055) * 55));
        }
        const dy = this.pos.y - prevY;
        this.headingAngle = Math.atan2(dy, vx);

        if (!this.hasFired && isAlienOnScreenForFire(this)) {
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

    private updatePatternFire(
        ctx: AlienUpdateContext,
        fireMode: 'AIMED' | 'FAN_3' | 'FAN_5' | 'CROSS' | 'RING'
    ) {
        if (!isAlienOnScreenForFire(this)) return;

        const cdMult = getEnemyFireCooldownMultiplier(ctx.currentLevel);
        const bulletMult = getEnemyBulletSpeedMultiplier(ctx.currentLevel);

        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const originX = this.pos.x + this.width / 2;
                const originY = this.pos.y + this.height * 0.85;
                const pCx = ctx.player.pos.x + ctx.player.width / 2;
                const pCy = ctx.player.pos.y + ctx.player.height / 2;
                const aimAngle = Math.atan2(pCy - originY, pCx - originX);

                if (fireMode === 'AIMED') {
                    const speed = 3.8 * bulletMult;
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - BULLET_SIZE.width / 2, y: originY },
                        width: BULLET_SIZE.width, height: BULLET_SIZE.height,
                        color: COLORS.enemyBulletFast, active: true,
                        velocity: Math.sin(aimAngle) * speed, vx: Math.cos(aimAngle) * speed,
                        isEnemy: true, bulletType: 'FAST', variant: 'ENEMY_FAST', damage: 12
                    });
                    this.fireCooldown = Math.round(115 * cdMult);
                } else if (fireMode === 'FAN_3') {
                    const speed = 3.3 * bulletMult;
                    const offsets = [-0.24, 0, 0.24];
                    for (let i = 0; i < offsets.length; i++) {
                        const a = aimAngle + offsets[i];
                        ctx.bullets.push({
                            id: nextEntityId(),
                            pos: { x: originX - 4, y: originY },
                            width: 8, height: 14,
                            color: COLORS.enemyBullet, active: true,
                            velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed,
                            isEnemy: true, bulletType: 'NORMAL', variant: 'ENEMY_NORMAL', damage: 10
                        });
                    }
                    this.fireCooldown = Math.round(145 * cdMult);
                } else if (fireMode === 'FAN_5') {
                    const speed = 3.0 * bulletMult;
                    const offsets = [-0.42, -0.21, 0, 0.21, 0.42];
                    for (let i = 0; i < offsets.length; i++) {
                        const a = aimAngle + offsets[i];
                        ctx.bullets.push({
                            id: nextEntityId(),
                            pos: { x: originX - 4, y: originY },
                            width: 8, height: 16,
                            color: COLORS.enemyBulletHeavy, active: true,
                            velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed,
                            isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_HEAVY', damage: 15
                        });
                    }
                    this.fireCooldown = Math.round(165 * cdMult);
                } else if (fireMode === 'CROSS') {
                    const speed = 3.2 * bulletMult;
                    const offsets = [-0.34, 0.34];
                    for (let i = 0; i < offsets.length; i++) {
                        const a = Math.PI * 0.5 + offsets[i];
                        ctx.bullets.push({
                            id: nextEntityId(),
                            pos: { x: originX - 7, y: originY },
                            width: 14, height: 14,
                            color: COLORS.enemyBulletBoomerang, active: true,
                            velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed,
                            isEnemy: true, bulletType: 'FAST', variant: 'ENEMY_BOOMERANG', damage: 14,
                            curveAccelX: offsets[i] < 0 ? 0.022 : -0.022,
                            curveAccelY: 0.012
                        });
                    }
                    this.fireCooldown = Math.round(130 * cdMult);
                } else if (fireMode === 'RING') {
                    const count = 8;
                    const speed = 2.6 * bulletMult;
                    const phaseOffset = (ctx.gameTime * 0.02) % (Math.PI * 2);
                    for (let i = 0; i < count; i++) {
                        const a = phaseOffset + (Math.PI * 2 * i) / count;
                        ctx.bullets.push({
                            id: nextEntityId(),
                            pos: { x: originX - 8, y: this.pos.y + this.height * 0.5 - 5 },
                            width: 16, height: 10,
                            color: COLORS.enemyBulletPlasmaRing, active: true,
                            velocity: Math.sin(a) * speed, vx: Math.cos(a) * speed,
                            isEnemy: true, bulletType: 'HEAVY', variant: 'ENEMY_PLASMA_RING', damage: 14,
                            baseWidth: 16, baseHeight: 10, growthRate: 0.008, maxScale: 1.8
                        });
                    }
                    this.fireCooldown = Math.round(150 * cdMult);
                }
                ctx.playSound('SHOOT');
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 95) - 1;
        if (this.fireCooldown <= 0) {
            this.telegraphTimer = 16;
            this.telegraphColor = fireMode === 'FAN_5' || fireMode === 'RING' ? '#fbbf24' : '#4ade80';
        }
    }

    private updateAssaultFire(ctx: AlienUpdateContext) {
        if (!isAlienOnScreenForFire(this)) return;

        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                const pCx = ctx.player.pos.x + ctx.player.width / 2;
                const pCy = ctx.player.pos.y + ctx.player.height / 2;
                const dx = pCx - (this.pos.x + this.width / 2);
                const dy = pCy - (this.pos.y + this.height);
                const baseAngle = Math.atan2(dy, dx);
                const speed = 2.8 * getEnemyBulletSpeedMultiplier(ctx.currentLevel);

                const phases = [0, Math.PI];
                for (let i = 0; i < phases.length; i++) {
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: this.pos.x + this.width / 2 - 5, y: this.pos.y + this.height },
                        width: 10, height: 12,
                        color: COLORS.enemyBulletWave,
                        active: true, velocity: Math.sin(baseAngle) * speed, vx: Math.cos(baseAngle) * speed, isEnemy: true,
                        bulletType: 'NORMAL', variant: 'ENEMY_WAVE', damage: 12,
                        waveAmp: 20, waveFreq: 0.13, wavePhase: phases[i]
                    });
                }
                this.fireCooldown = Math.round(145 * getEnemyFireCooldownMultiplier(ctx.currentLevel));
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 110) - 1;
        if (this.fireCooldown <= 0) {
            this.telegraphTimer = 20;
            this.telegraphColor = '#fbbf24';
        }
    }

    private updateStandardFire(ctx: AlienUpdateContext) {
        if (!isAlienOnScreenForFire(this)) return;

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
                    this.fireCooldown = Math.round((145 + Math.random() * 55) * cdMult);
                } else if (this.type === AlienType.REFLECTOR) {
                    // Expanding spiral galaxy orb toward player (grows ~2.8x in size while advancing)
                    const pCx = ctx.player.pos.x + ctx.player.width / 2;
                    const pCy = ctx.player.pos.y + ctx.player.height / 2;
                    const angle = Math.atan2(pCy - originY, pCx - originX);
                    const speed = 2.3 * bulletMult;
                    ctx.bullets.push({
                        id: nextEntityId(),
                        pos: { x: originX - 7, y: originY },
                        width: 14, height: 14,
                        baseWidth: 14, baseHeight: 14,
                        growthRate: 0.015, maxScale: 2.8,
                        color: PALETTES.REFLECTOR['3'], active: true,
                        velocity: Math.sin(angle) * speed, vx: Math.cos(angle) * speed,
                        isEnemy: true, bulletType: 'NORMAL', variant: 'ENEMY_GALAXY', damage: 15
                    });
                    this.fireCooldown = Math.round(155 * cdMult);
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
                    this.fireCooldown = Math.round((115 + Math.random() * 40) * cdMult);
                }
            }
            return;
        }

        this.fireCooldown = (this.fireCooldown ?? 115) - 1;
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
