import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import { CANVAS_WIDTH, COLORS, getEnemyBulletSpeedMultiplier } from '../../constants';
import { AlienEntity } from './entity';
import { checkBossPhaseTransition } from './bossPhase';
import { isModuleActive } from './bossModules';
import { nextEntityId } from '../../utils/id';

const BOSS_TELEGRAPH_FRAMES = 36;

export class BossAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (this.gatlingTimer === undefined) {
            this.gatlingTimer = 120;
            this.isGatlingFiring = false;
        }
        if (this.spiralAngle === undefined) {
            this.spiralAngle = 0;
        }
        if (this.bossPhase === undefined) {
            this.bossPhase = 1;
        }
    }

    update(ctx: AlienUpdateContext) {
        const { player, gameTime, bullets, playSound, createExplosion, currentLevel } = ctx;
        checkBossPhaseTransition(this, createExplosion, playSound, currentLevel);
        const phase = this.bossPhase ?? 1;
        const bulletMult = getEnemyBulletSpeedMultiplier(currentLevel);

        // 1. Movement: Tracking with inertia scaled by phase (1.0x / 1.25x / 1.45x)
        const speedMult = phase === 3 ? 1.45 : phase === 2 ? 1.25 : 1.0;
        const targetX = player.pos.x + player.width / 2 - this.width / 2;
        const dx = targetX - this.pos.x;
        let vx = dx * 0.02 * speedMult;
        const maxSpeed = 1.2 * speedMult;
        if (vx > maxSpeed) vx = maxSpeed;
        if (vx < -maxSpeed) vx = -maxSpeed;
        this.vx = vx;
        this.pos.x = Math.max(12, Math.min(CANVAS_WIDTH - this.width - 12, this.pos.x + vx));

        this.pos.y = Math.min(50, this.pos.y + 0.5);

        // 2. Attack: QUAD GATLING (Cooldown -> 36f Telegraph -> Firing) coupled to turret-l & turret-r
        if ((this.telegraphTimer || 0) > 0) {
            this.telegraphTimer = (this.telegraphTimer || 0) - 1;
            if (this.telegraphTimer <= 0) {
                this.isGatlingFiring = true;
                this.gatlingTimer = 180;
            }
        } else {
            this.gatlingTimer!--;
            if (this.gatlingTimer! <= 0) {
                if (this.isGatlingFiring) {
                    this.isGatlingFiring = false;
                    this.gatlingTimer = 120;
                } else {
                    this.telegraphTimer = BOSS_TELEGRAPH_FRAMES;
                    this.telegraphColor = '#ef4444';
                }
            }
        }

        const leftTurretActive = isModuleActive(this, 'turret-l');
        const rightTurretActive = isModuleActive(this, 'turret-r');
        const gatlingCadence = phase === 3 ? 8 : phase === 2 ? 10 : 12;

        if (this.isGatlingFiring && (leftTurretActive || rightTurretActive) && gameTime % gatlingCadence === 0) {
            const gunOffsets: number[] = [];
            if (leftTurretActive) gunOffsets.push(this.width * 0.09, this.width * 0.25);
            if (rightTurretActive) gunOffsets.push(this.width * 0.75, this.width * 0.91);

            const speed = 4.2 * bulletMult;
            for (let i = 0; i < gunOffsets.length; i++) {
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: this.pos.x + gunOffsets[i] - 5, y: this.pos.y + this.height - 10 },
                    width: 10,
                    height: 18,
                    color: '#ef4444',
                    active: true,
                    velocity: speed,
                    vx: 0,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'BOSS',
                    damage: 22
                });
            }
            if (gameTime % 24 === 0) playSound('SHOOT');
        }

        // Phase 2+: aimed 5x ENEMY_FAST fan salvo every 96f
        if (phase >= 2 && gameTime % 96 === 0) {
            const cx = this.pos.x + this.width / 2;
            const cy = this.pos.y + this.height;
            const baseAngle = Math.atan2(
                player.pos.y + player.height / 2 - cy,
                player.pos.x + player.width / 2 - cx
            );
            const speed = 4.0 * bulletMult;
            for (let i = -2; i <= 2; i++) {
                const a = baseAngle + i * 0.18;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 5, y: cy },
                    width: 10,
                    height: 10,
                    color: COLORS.enemyBulletFast,
                    active: true,
                    velocity: Math.sin(a) * speed,
                    vx: Math.cos(a) * speed,
                    isEnemy: true,
                    bulletType: 'FAST',
                    variant: 'ENEMY_FAST',
                    damage: 12
                });
            }
        }

        // 3. Attack: CORE SPIRAL & Phase 3 Bullet Hell
        const centerX = this.pos.x + this.width / 2;
        const centerY = this.pos.y + this.height / 2;

        if (phase === 3) {
            // Phase 3: Triple Spiral (variant: 'BOSS', readable #FFFFFF core)
            this.spiralAngle! += 0.075;
            if (gameTime % 5 === 0) {
                const speed = 2.8 * bulletMult;
                for (let i = 0; i < 3; i++) {
                    const angle = this.spiralAngle! + ((Math.PI * 2) / 3) * i;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: centerX - 6, y: centerY - 6 },
                        width: 12,
                        height: 12,
                        color: '#ef4444',
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'HEAVY',
                        variant: 'BOSS',
                        damage: 22
                    });
                }
            }

            // Phase 3 Ultimate Ring: 12 readable BOSS projectiles every 110f
            if (gameTime % 110 === 0) {
                const ringCount = 12;
                const ringOffset = (gameTime / 110) * 0.26;
                const speed = 2.6 * bulletMult;
                for (let i = 0; i < ringCount; i++) {
                    const angle = ringOffset + ((Math.PI * 2) / ringCount) * i;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: centerX - 7, y: centerY - 7 },
                        width: 14,
                        height: 14,
                        color: '#ef4444',
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'HEAVY',
                        variant: 'BOSS',
                        damage: 22
                    });
                }
                playSound('SHOOT');
            }
        } else {
            // Phase 1 & Phase 2: Double Spiral
            this.spiralAngle! += phase === 2 ? 0.065 : 0.05;
            const spiralCadence = phase === 2 ? 4 : 5;
            if (gameTime % spiralCadence === 0) {
                const speed = (phase === 2 ? 3.1 : 2.8) * bulletMult;
                for (let i = 0; i < 2; i++) {
                    const angle = this.spiralAngle! + Math.PI * i;
                    bullets.push({
                        id: nextEntityId(),
                        pos: { x: centerX - 5, y: centerY - 5 },
                        width: 10,
                        height: 10,
                        color: COLORS.enemyBulletDestructible,
                        active: true,
                        velocity: Math.sin(angle) * speed,
                        vx: Math.cos(angle) * speed,
                        isEnemy: true,
                        bulletType: 'DESTRUCTIBLE',
                        variant: 'ENEMY_DESTRUCTIBLE',
                        damage: 15
                    });
                }
            }
        }
    }
}
