import { CANVAS_WIDTH } from '../../constants';
import { CubicBezierSegment, PathEasing, Vec2 } from './types';

export const applyEasing = (t: number, easing: PathEasing = 'linear'): number => {
    const u = t <= 0 ? 0 : t >= 1 ? 1 : t;
    switch (easing) {
        case 'easeIn':
            return u * u;
        case 'easeOut':
            return 1 - (1 - u) * (1 - u);
        case 'easeInOut':
            return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
        case 'linear':
        default:
            return u;
    }
};

/**
 * Zero-allocation cubic Bezier position evaluator.
 * B(t) = (1-t)^3 P0 + 3(1-t)^2 t P1 + 3(1-t) t^2 P2 + t^3 P3
 */
export const evalCubicBezierInto = (seg: CubicBezierSegment, rawT: number, out: Vec2): void => {
    const t = applyEasing(rawT, seg.easing);
    const inv = 1 - t;
    const inv2 = inv * inv;
    const inv3 = inv2 * inv;
    const t2 = t * t;
    const t3 = t2 * t;
    const b1 = 3 * inv2 * t;
    const b2 = 3 * inv * t2;

    out.x = inv3 * seg.p0.x + b1 * seg.p1.x + b2 * seg.p2.x + t3 * seg.p3.x;
    out.y = inv3 * seg.p0.y + b1 * seg.p1.y + b2 * seg.p2.y + t3 * seg.p3.y;
};

/**
 * Zero-allocation cubic Bezier derivative (tangent vector) evaluator.
 * B'(t) = 3(1-t)^2 (P1 - P0) + 6(1-t)t (P2 - P1) + 3t^2 (P3 - P2)
 */
export const evalCubicBezierDerivativeInto = (seg: CubicBezierSegment, rawT: number, out: Vec2): void => {
    const t = applyEasing(rawT, seg.easing);
    const inv = 1 - t;
    const a = 3 * inv * inv;
    const b = 6 * inv * t;
    const c = 3 * t * t;

    out.x = a * (seg.p1.x - seg.p0.x) + b * (seg.p2.x - seg.p1.x) + c * (seg.p3.x - seg.p2.x);
    out.y = a * (seg.p1.y - seg.p0.y) + b * (seg.p2.y - seg.p1.y) + c * (seg.p3.y - seg.p2.y);
};

export const evalCubicBezier = (seg: CubicBezierSegment, rawT: number): Vec2 => {
    const out: Vec2 = { x: 0, y: 0 };
    evalCubicBezierInto(seg, rawT, out);
    return out;
};

export const evalCubicBezierTangent = (seg: CubicBezierSegment, rawT: number): Vec2 => {
    const out: Vec2 = { x: 0, y: 0 };
    evalCubicBezierDerivativeInto(seg, rawT, out);
    return out;
};

/** Builds a straight cubic Bezier segment between two points. */
export const makeLineSegment = (
    from: Vec2,
    to: Vec2,
    duration: number,
    easing: PathEasing = 'linear'
): CubicBezierSegment => ({
    p0: { x: from.x, y: from.y },
    p1: { x: from.x + (to.x - from.x) / 3, y: from.y + (to.y - from.y) / 3 },
    p2: { x: from.x + ((to.x - from.x) * 2) / 3, y: from.y + ((to.y - from.y) * 2) / 3 },
    p3: { x: to.x, y: to.y },
    duration: Math.max(1, Math.round(duration)),
    easing
});

/** Degree-elevates a quadratic Bezier (p0, control, p2) into an exact cubic Bezier segment. */
export const makeQuadSegment = (
    p0: Vec2,
    control: Vec2,
    p2: Vec2,
    duration: number,
    easing: PathEasing = 'linear'
): CubicBezierSegment => ({
    p0: { x: p0.x, y: p0.y },
    p1: { x: p0.x + (2 / 3) * (control.x - p0.x), y: p0.y + (2 / 3) * (control.y - p0.y) },
    p2: { x: p2.x + (2 / 3) * (control.x - p2.x), y: p2.y + (2 / 3) * (control.y - p2.y) },
    p3: { x: p2.x, y: p2.y },
    duration: Math.max(1, Math.round(duration)),
    easing
});

/** Mirrors a cubic Bezier segment horizontally across CANVAS_WIDTH / 2. */
export const mirrorSegmentX = (seg: CubicBezierSegment, width: number = CANVAS_WIDTH): CubicBezierSegment => ({
    p0: { x: width - seg.p0.x, y: seg.p0.y },
    p1: { x: width - seg.p1.x, y: seg.p1.y },
    p2: { x: width - seg.p2.x, y: seg.p2.y },
    p3: { x: width - seg.p3.x, y: seg.p3.y },
    duration: seg.duration,
    easing: seg.easing
});

export const mirrorSegmentsX = (
    segments: CubicBezierSegment[],
    width: number = CANVAS_WIDTH
): CubicBezierSegment[] => segments.map(s => mirrorSegmentX(s, width));

export const offsetSegment = (seg: CubicBezierSegment, dx: number, dy: number): CubicBezierSegment => ({
    p0: { x: seg.p0.x + dx, y: seg.p0.y + dy },
    p1: { x: seg.p1.x + dx, y: seg.p1.y + dy },
    p2: { x: seg.p2.x + dx, y: seg.p2.y + dy },
    p3: { x: seg.p3.x + dx, y: seg.p3.y + dy },
    duration: seg.duration,
    easing: seg.easing
});

export const offsetSegments = (
    segments: CubicBezierSegment[],
    dx: number,
    dy: number
): CubicBezierSegment[] => segments.map(s => offsetSegment(s, dx, dy));
