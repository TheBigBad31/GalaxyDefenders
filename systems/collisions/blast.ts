
import { Alien } from '../../types';
import { CollisionContext } from './types';
import { findBlastHitModules, hasActivePeripheralModules, hasActiveShieldGen } from '../aliens/bossModules';
import { nextEntityId } from '../../utils/id';

export const handleBlastZones = (ctx: CollisionContext) => {
    const { blastZones, particles, handleAlienHit, grid } = ctx;

    for (let z = 0; z < blastZones.length; z++) {
        const zone = blastZones[z];
        zone.life -= zone.decay;

        if (zone.kind === 'STASIS') {
            // Gentle floating temporal motes inside the stasis field (no damage)
            if (Math.random() > 0.72) {
                const angle = Math.random() * Math.PI * 2;
                const dist = Math.random() * zone.radius * 0.88;
                particles.push({
                    id: nextEntityId(),
                    pos: { x: zone.x + Math.cos(angle) * dist, y: zone.y + Math.sin(angle) * dist },
                    velocity: { x: (Math.random() - 0.5) * 0.35, y: -0.35 },
                    life: 0.55,
                    color: Math.random() > 0.5 ? '#38bdf8' : '#c084fc',
                    size: Math.random() * 2.5 + 1.5,
                    type: 'SPARK',
                    decay: 0.025
                });
            }
            continue;
        }

        // Visual effects for the blast
        if (Math.random() > 0.5) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * zone.radius;
            particles.push({
                id: nextEntityId(),
                pos: { x: zone.x + Math.cos(angle) * dist, y: zone.y + Math.sin(angle) * dist },
                velocity: { x: 0, y: -1 },
                life: 0.6,
                color: Math.random() > 0.5 ? '#facc15' : '#ef4444',
                size: Math.random() * 4 + 2,
                type: 'SMOKE',
                decay: 0.05
            });
        }

        // Damage Tick (capped by ticksRemaining, max 5 ticks per blast)
        const hasTicks = zone.ticksRemaining === undefined || zone.ticksRemaining > 0;
        if (hasTicks) {
            zone.damageTimer--;
            if (zone.damageTimer <= 0) {
                zone.damageTimer = zone.damageInterval;
                if (zone.ticksRemaining !== undefined) {
                    zone.ticksRemaining--;
                }

                const blastArea = {
                    pos: { x: zone.x - zone.radius, y: zone.y - zone.radius },
                    width: zone.radius * 2,
                    height: zone.radius * 2
                };

                const nearbyAliens = grid.retrieve(blastArea);

                for (let i = 0; i < nearbyAliens.length; i++) {
                    const alien = nearbyAliens[i] as Alien;
                    if (!alien.active) continue;
                    if (alien.returnTimer && alien.returnTimer > 0) continue;

                    const baseDamage = zone.damage || 0.5;
                    if (alien.modules && alien.modules.length > 0) {
                        const hitMods = findBlastHitModules(alien, zone.x, zone.y, zone.radius);
                        if (hitMods.length > 0) {
                            const coreProtected = hasActiveShieldGen(alien) || hasActivePeripheralModules(alien);
                            for (let m = 0; m < hitMods.length; m++) {
                                if (!alien.active) break;
                                const mod = hitMods[m];
                                const dmg = mod.kind === 'CORE' && coreProtected ? baseDamage * 0.7 : baseDamage;
                                handleAlienHit(alien, dmg, mod.id);
                            }
                            continue;
                        }
                    }

                    const centerX = alien.pos.x + alien.width / 2;
                    const centerY = alien.pos.y + alien.height / 2;
                    const dist = Math.hypot(centerX - zone.x, centerY - zone.y);

                    if (dist < zone.radius) {
                        handleAlienHit(alien, baseDamage);
                    }
                }
            }
        }
    }

    for (let i = blastZones.length - 1; i >= 0; i--) {
        if (blastZones[i].life <= 0) blastZones.splice(i, 1);
    }
};
