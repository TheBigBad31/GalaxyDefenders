import { AlienEntity } from './entity';
import { AlienUpdateContext } from './types';
import { Alien } from '../../types';
import { CANVAS_WIDTH, CANVAS_HEIGHT, getEnemyFireCooldownMultiplier } from '../../constants';
import { nextEntityId } from '../../utils/id';
import { isAlienOnScreenForFire, stepAlienPath } from '../paths/runner';

const CHARGE_DURATION = 72;
const BEAM_DURATION = 48;
const BEAM_WIDTH = 18;

export class BeamCorvetteAlien extends AlienEntity {
    constructor(props: Alien) {
        super(props);
        if (!this.ufoState) {
            this.ufoState = 'PATROL';
            this.beamTimer = 60 + Math.floor(Math.random() * 40);
        }
    }

    update(ctx: AlienUpdateContext): void {
        const { gameTime, currentLevel, bullets, playSound } = ctx;

        if (this.pathState) {
            stepAlienPath(this, ctx);
            if (!this.active || this.pathState.phase === 'DELAY' || this.pathState.phase === 'DONE') return;
        } else {
            // Descend into upper-mid patrol band
            if (this.pos.y < 130) {
                this.pos.y += Math.max(0.6, Math.abs(this.vy));
            }
        }

        if (this.ufoState === 'PATROL') {
            if (!this.pathState) {
                const prevX = this.pos.x;
                const t = (gameTime + this.timeOffset) * 0.018;
                this.pos.x = Math.max(24, Math.min(CANVAS_WIDTH - this.width - 24, this.startX + Math.sin(t) * 85));
                this.vx = this.pos.x - prevX;
                this.headingAngle = Math.PI * 0.5;
            }

            if (!isAlienOnScreenForFire(this)) return;

            this.beamTimer = (this.beamTimer ?? 120) - 1;
            if (this.beamTimer <= 0 && this.pos.y >= 40) {
                this.ufoState = 'CHARGE';
                this.beamTimer = CHARGE_DURATION;
                this.telegraphTimer = CHARGE_DURATION;
                this.telegraphColor = '#ef4444';
                playSound('SHIELD');
            }
        } else if (this.ufoState === 'CHARGE') {
            if (!isAlienOnScreenForFire(this) || this.pathState?.phase === 'EXIT') {
                this.ufoState = 'PATROL';
                this.telegraphTimer = 0;
                return;
            }
            // Hold steady while charging vertical beam
            this.beamTimer = (this.beamTimer ?? CHARGE_DURATION) - 1;
            this.telegraphTimer = Math.max(0, this.beamTimer);
            if (this.beamTimer <= 0) {
                this.ufoState = 'BEAM';
                this.beamTimer = BEAM_DURATION;
                const beamY = this.pos.y + this.height;
                bullets.push({
                    id: nextEntityId(),
                    pos: { x: this.pos.x + this.width / 2 - BEAM_WIDTH / 2, y: beamY },
                    width: BEAM_WIDTH,
                    height: Math.max(40, CANVAS_HEIGHT - beamY),
                    color: '#ef4444',
                    active: true,
                    velocity: 0,
                    vx: 0,
                    isEnemy: true,
                    variant: 'UFO_BEAM',
                    lifeTime: BEAM_DURATION,
                    damage: 2
                });
                playSound('BEAM_GUN');
            }
        } else if (this.ufoState === 'BEAM') {
            this.beamTimer = (this.beamTimer ?? BEAM_DURATION) - 1;
            if (this.beamTimer <= 0) {
                this.ufoState = 'PATROL';
                this.beamTimer = Math.round(120 * getEnemyFireCooldownMultiplier(currentLevel));
            }
        }
    }
}
