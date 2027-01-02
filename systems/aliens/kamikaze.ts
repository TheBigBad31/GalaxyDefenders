import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../../constants';
import { COMBAT_ARENA_BOUNDS, stepAlienPath } from '../paths/runner';

export const KAMIKAZE_TELEGRAPH_FRAMES = 25;
export const KAMIKAZE_DASH_SPEED = 6.2;

export class KamikazeAlien extends AlienEntity {
    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        const { player, gameTime, aliens } = ctx;

        if (alien.pathState) {
            stepAlienPath(alien, ctx);
            return;
        }

        const centerX = alien.pos.x + alien.width / 2;
        const centerY = alien.pos.y + alien.height / 2;

        if (alien.phase === 'PROTECT') {
            if (alien.protectTimer !== undefined) alien.protectTimer--;

            const parent = aliens.find(a => a.id === alien.parentAlienId && a.active);

            if (parent && (alien.protectTimer || 0) > 0) {
                const t = (gameTime + alien.timeOffset) * 0.05;
                const radius = 60 + Math.sin(t * 0.5) * 20;
                const targetX = (parent.pos.x + parent.width / 2) + Math.cos(t) * radius - alien.width / 2;
                const targetY = (parent.pos.y + parent.height / 2) + Math.sin(t) * radius - alien.height / 2;
                alien.pos.x += (targetX - alien.pos.x) * 0.1;
                alien.pos.y += (targetY - alien.pos.y) * 0.1;
            } else {
                alien.phase = 'TRACKING';
            }
        } else if (alien.phase === 'TRACKING' || !alien.phase) {
            const targetX = player.pos.x + player.width / 2;
            const targetY = player.pos.y + player.height / 2;
            const dist = Math.hypot(targetX - centerX, targetY - centerY);

            if (dist < 250) {
                alien.phase = 'TELEGRAPH';
                alien.telegraphTimer = KAMIKAZE_TELEGRAPH_FRAMES;
                alien.telegraphColor = '#ef4444';
                const dx = targetX - centerX;
                const dy = targetY - centerY;
                const angle = Math.atan2(dy, dx);
                alien.lockedVector = { x: Math.cos(angle), y: Math.sin(angle) };
            } else {
                const dx = targetX - alien.pos.x;
                const dy = targetY - alien.pos.y;
                const angle = Math.atan2(dy, dx);
                const wiggle = Math.sin(gameTime * 0.2) * 2;
                const trackingSpeed = 1.5;
                alien.pos.x += Math.cos(angle) * trackingSpeed + (Math.cos(angle + Math.PI / 2) * wiggle * 0.5);
                alien.pos.y += Math.sin(angle) * trackingSpeed;
            }
        } else if (alien.phase === 'TELEGRAPH') {
            alien.telegraphTimer = (alien.telegraphTimer ?? KAMIKAZE_TELEGRAPH_FRAMES) - 1;
            if (alien.telegraphTimer <= 0) {
                alien.phase = 'LOCKED';
            }
        } else if (alien.phase === 'LOCKED' || alien.phase === 'CHARGE') {
            if (alien.lockedVector) {
                const vx = alien.lockedVector.x * KAMIKAZE_DASH_SPEED;
                const vy = alien.lockedVector.y * KAMIKAZE_DASH_SPEED;
                alien.vx = vx;
                alien.vy = vy;
                alien.headingAngle = Math.atan2(vy, vx);
                alien.pos.x += vx;
                alien.pos.y += vy;

                // Persistent re-entry from top if dash misses and exits screen
                if (
                    alien.pos.y > CANVAS_HEIGHT + 24 ||
                    alien.pos.x < -alien.width - 24 ||
                    alien.pos.x > CANVAS_WIDTH + 24 ||
                    alien.pos.y < -alien.height - 40
                ) {
                    alien.pos.y = -alien.height;
                    alien.pos.x = Math.max(
                        COMBAT_ARENA_BOUNDS.minX,
                        Math.min(COMBAT_ARENA_BOUNDS.maxX - alien.width, alien.pos.x)
                    );
                    alien.phase = 'TRACKING';
                    alien.lockedVector = undefined;
                }
            }
        }
    }
}