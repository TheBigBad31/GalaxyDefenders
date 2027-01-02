
import { Alien, BlastZone, Bullet, Particle, Player, SoundType } from '../../types';

export interface BulletUpdateContext {
    bullet: Bullet;
    bullets?: Bullet[];
    blastZones?: BlastZone[];
    gameTime: number;
    particles: Particle[];
    playSound: (type: SoundType) => void;
    player: Player;
    aliens?: Alien[];
}
