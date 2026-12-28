import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import { CANVAS_WIDTH, CANVAS_HEIGHT } from '../../constants';
import { nextEntityId } from '../../utils/id';

const UFO_BEAM_DURATION = 75;
const UFO_BEAM_WIDTH = 28;

export class UfoAlien extends AlienEntity {
    update(ctx: AlienUpdateContext): void {
        const alien: Alien = this;
        if (!alien.ufoState) {
            alien.ufoState = 'PATROL';
            alien.beamTimer = 0;
        }

        // Hover Effect
        alien.pos.y = 180 + Math.sin(ctx.gameTime * 0.05) * 20;

        if (alien.ufoState === 'PATROL') {
            alien.pos.x += alien.vx || 0;

            if (alien.pos.x > CANVAS_WIDTH - alien.width && (alien.vx || 0) > 0) {
                alien.vx = -Math.abs(alien.vx || 0);
            }
            if (alien.pos.x < 0 && (alien.vx || 0) < 0) {
                alien.vx = Math.abs(alien.vx || 0);
            }

            alien.beamTimer = (alien.beamTimer || 0) + 1;
            if (alien.beamTimer >= 120) {
                alien.ufoState = 'CHARGE';
                alien.beamTimer = 60;
                alien.telegraphTimer = 60;
                alien.telegraphColor = '#ef4444';
            }
        } else if (alien.ufoState === 'CHARGE') {
            alien.beamTimer = (alien.beamTimer ?? 60) - 1;
            alien.telegraphTimer = Math.max(0, alien.beamTimer);
            if (alien.beamTimer <= 0) {
                alien.ufoState = 'BEAM';
                alien.beamTimer = UFO_BEAM_DURATION;
                const beamY = alien.pos.y + alien.height;
                ctx.bullets.push({
                    id: nextEntityId(),
                    pos: { x: alien.pos.x + alien.width / 2 - UFO_BEAM_WIDTH / 2, y: beamY },
                    width: UFO_BEAM_WIDTH,
                    height: CANVAS_HEIGHT - beamY,
                    color: '#ef4444',
                    active: true,
                    velocity: 0,
                    vx: 0,
                    isEnemy: true,
                    variant: 'UFO_BEAM',
                    lifeTime: UFO_BEAM_DURATION,
                    damage: 3
                });
            }
        } else if (alien.ufoState === 'BEAM') {
            alien.beamTimer = (alien.beamTimer ?? UFO_BEAM_DURATION) - 1;
            if (alien.beamTimer <= 0) {
                alien.ufoState = 'PATROL';
                alien.beamTimer = 0;
            }
        }
    }
}
