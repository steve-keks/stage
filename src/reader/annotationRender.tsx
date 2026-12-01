import { getStroke } from 'perfect-freehand';
import type { AnnotationData, Point, StampId } from '../db/types';

// Overlay units: 1000 per page height; x is scaled by the page aspect.
export const U = 1000;

export function svgPathFromStroke(pts: number[][]): string {
  if (!pts.length) return '';
  const d = pts.reduce<(string | number)[]>(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0.toFixed(2), y0.toFixed(2), ((x0 + x1) / 2).toFixed(2), ((y0 + y1) / 2).toFixed(2));
      return acc;
    },
    ['M', ...pts[0].map((v) => v.toFixed(2)), 'Q'],
  );
  d.push('Z');
  return d.join(' ');
}

export function strokePath(points: Point[], width: number, aspect: number, hasPressure: boolean, complete = true) {
  const pts = points.map(([x, y, p]) => [x * aspect * U, y * U, p]);
  const outline = getStroke(pts, {
    size: width * U,
    thinning: hasPressure ? 0.6 : 0.35,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure: !hasPressure,
    last: complete,
  });
  return svgPathFromStroke(outline);
}

export function polylinePath(points: Point[], aspect: number) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * aspect * U).toFixed(1)} ${(y * U).toFixed(1)}`).join(' ');
}

const DYNAMICS = new Set(['p', 'mp', 'mf', 'f', 'ff']);

export function StampGlyph({ stamp, x, y, s, color }: { stamp: StampId; x: number; y: number; s: number; color: string }) {
  const sw = s * 0.09;
  if (/^[1-5]$/.test(stamp)) {
    return <text x={x} y={y} fontSize={s} fill={color} fontWeight={700} fontFamily="Arial, sans-serif"
      textAnchor="middle" dominantBaseline="central">{stamp}</text>;
  }
  if (DYNAMICS.has(stamp)) {
    return <text x={x} y={y} fontSize={s * 1.1} fill={color} fontWeight={700} fontStyle="italic"
      fontFamily="'Times New Roman', Georgia, serif" textAnchor="middle" dominantBaseline="central">{stamp}</text>;
  }
  switch (stamp) {
    case 'breath':
      return <text x={x} y={y} fontSize={s * 1.6} fill={color} fontWeight={700}
        fontFamily="'Times New Roman', Georgia, serif" textAnchor="middle" dominantBaseline="central">’</text>;
    case 'fermata':
      return (
        <g fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round">
          <path d={`M${x - 0.6 * s} ${y + 0.25 * s} A${0.6 * s} ${0.6 * s} 0 0 1 ${x + 0.6 * s} ${y + 0.25 * s}`} />
          <circle cx={x} cy={y + 0.12 * s} r={0.1 * s} fill={color} stroke="none" />
        </g>
      );
    case 'accent':
      return <path d={`M${x - 0.5 * s} ${y - 0.25 * s} L${x + 0.5 * s} ${y} L${x - 0.5 * s} ${y + 0.25 * s}`}
        fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />;
    case 'downbow':
      return (
        <g fill={color} stroke={color} strokeWidth={sw}>
          <path d={`M${x - 0.4 * s} ${y + 0.4 * s} V${y - 0.35 * s} H${x + 0.4 * s} V${y + 0.4 * s}`} fill="none" />
          <rect x={x - 0.4 * s} y={y - 0.4 * s} width={0.8 * s} height={0.16 * s} stroke="none" />
        </g>
      );
    case 'upbow':
      return <path d={`M${x - 0.32 * s} ${y - 0.4 * s} L${x} ${y + 0.4 * s} L${x + 0.32 * s} ${y - 0.4 * s}`}
        fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />;
  }
  return null;
}

export function AnnotationShape({ data, aspect }: { data: AnnotationData; aspect: number }) {
  switch (data.kind) {
    case 'stroke': {
      if (data.tool === 'highlighter') {
        return <path d={polylinePath(data.points, aspect)} fill="none" stroke={data.color} strokeOpacity={0.35}
          strokeWidth={data.width * U} strokeLinecap="round" strokeLinejoin="round" style={{ mixBlendMode: 'multiply' }} />;
      }
      const hasPressure = data.points.some((p) => p[2] !== 0.5);
      return <path d={strokePath(data.points, data.width, aspect, hasPressure)} fill={data.color} />;
    }
    case 'text':
      return (
        <text x={data.x * aspect * U} y={data.y * U} fontSize={data.size * U} fill={data.color}
          fontFamily="Arial, sans-serif" fontWeight={600} dominantBaseline="hanging">
          {data.text.split('\n').map((line, i) => <tspan key={i} x={data.x * aspect * U} dy={i ? data.size * U * 1.2 : 0}>{line}</tspan>)}
        </text>
      );
    case 'stamp':
      return <StampGlyph stamp={data.stamp} x={data.x * aspect * U} y={data.y * U} s={data.size * U} color={data.color} />;
  }
}

/** Does the point (normalized) hit this annotation? r is the eraser radius in page-height units. */
export function hitTest(data: AnnotationData, x: number, y: number, r: number, aspect: number): boolean {
  const dist = (ax: number, ay: number) => Math.hypot((ax - x) * aspect, ay - y);
  switch (data.kind) {
    case 'stroke': {
      const rr = r + data.width / 2;
      for (let i = 0; i < data.points.length; i++) {
        const [ax, ay] = data.points[i];
        if (dist(ax, ay) <= rr) return true;
        const next = data.points[i + 1];
        if (next && segDist(ax * aspect, ay, next[0] * aspect, next[1], x * aspect, y) <= rr) return true;
      }
      return false;
    }
    case 'text': {
      const w = (data.size * Math.max(...data.text.split('\n').map((l) => l.length)) * 0.6) / aspect;
      const h = data.size * 1.2 * data.text.split('\n').length;
      return x >= data.x - r && x <= data.x + w + r && y >= data.y - r && y <= data.y + h + r;
    }
    case 'stamp':
      return dist(data.x, data.y) <= data.size * 0.7 + r;
  }
}

function segDist(x1: number, y1: number, x2: number, y2: number, px: number, py: number) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
