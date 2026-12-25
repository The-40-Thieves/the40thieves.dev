import type { AtlasId } from '../lib/stack';
import type { AtlasRow } from '../lib/tool-atlas';

interface Props {
  rows: AtlasRow[];
  visible: AtlasRow[];
  active: AtlasRow[];
  pointed?: AtlasId;
}

// Keep each side of the orbit clear of the center globe, even when filtered.
function bearing(i: number, total: number) {
  const half = Math.ceil(total / 2);
  const right = i >= half;
  const step = right ? i - half : i;
  const length = right ? total - half : half;
  const angle = length === 1 ? 0 : (step / (length - 1) - 0.5) * 1.82;
  const side = right ? 1 : -1;
  return [Math.round(side * 300 * Math.cos(angle)), Math.round(109 * Math.sin(angle))];
}

export function AtlasHorizon({ rows, visible, active, pointed }: Props) {
  return (
    <header className="ta-horizon" data-landscape="">
      <div className="ta-range" aria-hidden="true" />
      <div className="shell">
        <div className="ta-heading">
          <p className="ta-kicker">Model Context Protocol</p>
          <h1 id="atlas-title">
            Tool <em>Atlas</em>
            <span aria-hidden="true">.</span>
          </h1>
          <p>Find MCP tools and build a stack for your coding agent.</p>
        </div>
        <div className="ta-sky" aria-hidden="true">
          <svg viewBox="-340 -165 680 330" fill="none" stroke="currentColor">
            <g strokeWidth=".8">
              <path d="M-332 0H332 M0 -159V159" strokeDasharray="1 5" opacity=".55" />
              <circle r="149" opacity=".32" />
              <circle r="145" strokeDasharray="1 6" opacity=".65" />
              <ellipse rx="266" ry="94" transform="rotate(16)" opacity=".54" />
              <ellipse
                rx="260"
                ry="90"
                transform="rotate(16)"
                strokeDasharray="2 6"
                opacity=".45"
              />
              <g transform="rotate(-9)">
                <ellipse rx="311" ry="117" strokeDasharray="1 4" opacity=".72" />
                <ellipse rx="300" ry="109" opacity=".78" />
                {rows.map(({ id }, i) => {
                  const [x, y] = bearing(i, rows.length);
                  return (
                    <g
                      key={id}
                      data-station={id}
                      transform={'translate(' + String(x) + ' ' + String(y) + ') rotate(9)'}
                      data-visible={visible.some((r) => r.id === id)}
                      data-on={active.some((r) => r.id === id)}
                      data-pointed={pointed === id}
                    >
                      <circle className="ta-signal" r="9" />
                      <circle className="ta-pin" r="3.8" strokeWidth="1.4" />
                      <text
                        x={x < 0 ? -13 : 13}
                        textAnchor={x < 0 ? 'end' : 'start'}
                        y="4"
                        stroke="none"
                        fill="currentColor"
                      >
                        {String(i + 1).padStart(2, '0')}
                      </text>
                    </g>
                  );
                })}
              </g>
            </g>
          </svg>
          <div className="ta-globe" />
        </div>
      </div>
    </header>
  );
}

export function StackPlate() {
  return (
    <svg viewBox="-110 -54 220 108" aria-hidden="true" fill="none" stroke="currentColor">
      <defs>
        <linearGradient id="stack-metal" x2="1" y2=".45">
          <stop stopColor="var(--soft-base)" />
          <stop offset=".55" stopColor="var(--instrument-sheen)" stopOpacity=".48" />
          <stop offset="1" stopColor="var(--soft-base)" />
        </linearGradient>
      </defs>
      <g opacity=".5" strokeDasharray="2 4" strokeWidth=".7">
        <path d="M-96 -42L96 42M96 -42L-96 42M-108 0H108" />
        <ellipse rx="90" ry="29" />
      </g>
      {[17, 0, -17].map((y, i) => (
        <g key={y} transform={'translate(0 ' + String(y) + ')'} strokeWidth=".85">
          <path d="M-51 0v8L0 30 51 8V0" fill="var(--instrument-void)" />
          <path d="M-51 0 0 -22 51 0 0 22Z" fill="url(#stack-metal)" />
          <path d="M-43 0 0 -18 43 0 0 18Z" opacity=".66" />
          <path d="M-45 7l16 7M10 22l30 -13" strokeDasharray="1 2" />
          <circle
            cx="-10"
            cy="21"
            r="1.8"
            fill={i === 2 ? 'var(--folio-mark)' : 'currentColor'}
            stroke="none"
          />
        </g>
      ))}
    </svg>
  );
}
