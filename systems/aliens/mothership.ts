import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien, AlienType } from '../../types';
import { spawnKamikaze } from '../spawning/factories';
import { checkBossPhaseTransition } from './bossPhase';
import { isModuleActive } from './bossModules';
import { nextEntityId } from '../../utils/id';

export class MothershipAlien extends AlienEntity {
    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { gameTime, aliens, bullets, playSound, player, createExplosion } = ctx;
        const isSupreme = alien.type === AlienType.SUPREME_MOTHERSHIP;
        if (isSupreme) {
            checkBossPhaseTransition(alien, createExplosion, playSound);
        }
        const phase = isSupreme ? (alien.bossPhase ?? 1) : 1;

        // Movement: Sine wave scaled by phase (1.0x / 1.25x / 1.45x)
        const speedMult = phase === 3 ? 1.45 : phase === 2 ? 1.25 : 1.0;
        alien.pos.y = Math.min(60, alien.pos.y + alien.vy);
        const prevX = alien.pos.x;
        alien.pos.x = alien.startX + Math.sin(gameTime * 0.01 * speedMult) * 250;
        alien.vx = alien.pos.x - prevX;

        // Spawning logic coupled to bay-l & bay-r
        if (alien.spawnTimer !== undefined) {
            alien.spawnTimer--;
            if (alien.spawnTimer <= 0) {
                const leftBayActive = isModuleActive(alien, 'bay-l');
                const rightBayActive = isModuleActive(alien, 'bay-r');
                let spawned = false;

                if (isSupreme) {
                    if (leftBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        aliens.push(spawnKamikaze(alien.pos.x + 30, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        spawned = true;
                    }
                    if (rightBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 30, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 20, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        spawned = true;
                    }
                    alien.spawnTimer = phase === 3 ? 115 : phase === 2 ? 130 : 180;
                } else {
                    if (leftBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        spawned = true;
                    }
                    if (rightBayActive) {
                        aliens.push(spawnKamikaze(alien.pos.x + alien.width - 20, alien.pos.y + alien.height / 2, alien.squadId || 'ms', alien.id));
                        spawned = true;
                    }
                    alien.spawnTimer = 240;
                }

                if (spawned) {
                    playSound('BOSS_SPAWN');
                }
            }
        }

        if (!isSupreme) return;

        const cx = alien.pos.x + alien.width / 2;
        const cy = alien.pos.y + alien.height;

        // Phase 2: 8x ENEMY_POD ring every 180f
        if (phase === 2 && gameTime % 180 === 0) {
            const podCount = 8;
            const podSpeed = 2.6;
            for (let i = 0; i < podCount; i++) {
                const a = ((Math.PI * 2) / podCount) * i + (gameTime * 0.01);
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 6, y: alien.pos.y + alien.height / 2 - 6 },
                    width: 12,
                    height: 12,
                    color: '#a855f7',
                    active: true,
                    velocity: Math.sin(a) * podSpeed,
                    vx: Math.cos(a) * podSpeed,
                    isEnemy: true,
                    bulletType: 'NORMAL',
                    variant: 'ENEMY_POD',
                });
            }
            playSound('SHOOT');
        }

        // Phase 3: Alternating 14x BOSS ring every 120f
        if (phase === 3 && gameTime % 120 === 0) {
            const ringCount = 14;
            const ringSpeed = 2.7;
            const altOffset = (Math.floor(gameTime / 120) % 2) * (Math.PI / ringCount);
            for (let i = 0; i < ringCount; i++) {
                const a = altOffset + ((Math.PI * 2) / ringCount) * i;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - 7, y: alien.pos.y + alien.height / 2 - 7 },
                    width: 14,
                    height: 14,
                    color: '#ef4444',
                    active: true,
                    velocity: Math.sin(a) * ringSpeed,
                    vx: Math.cos(a) * ringSpeed,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'BOSS',
                });
            }
            playSound('SHOOT');
        }

        // SUPREME SPECIAL: Homing Missiles (1x in P1/P2 every 420f, 2x in P3 every 360f)
        const homingInterval = phase === 3 ? 360 : 420;
        if (gameTime % homingInterval === 0) {
            const pCx = player.pos.x + player.width / 2;
            const pCy = player.pos.y + player.height / 2;
            const dx = pCx - cx;
            const dy = pCy - cy;
            const baseAngle = Math.atan2(dy, dx);
            const speed = 1.8;
            const size = 28;
            const angles = phase === 3 ? [baseAngle - 0.3, baseAngle + 0.3] : [baseAngle];

            for (let i = 0; i < angles.length; i++) {
                const a = angles[i];
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: cx - size / 2 + (angles.length > 1 ? (i === 0 ? -18 : 18) : 0), y: cy },
                    width: size,
                    height: size,
                    color: '#c084fc',
                    active: true,
                    velocity: Math.sin(a) * speed,
                    vx: Math.cos(a) * speed,
                    isEnemy: true,
                    bulletType: 'HEAVY',
                    variant: 'ENEMY_HOMING',
                });
            }
            createExplosion(cx, cy, '#c084fc', 'MEDIUM');
        }
    }
}
