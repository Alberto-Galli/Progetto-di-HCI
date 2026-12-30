import React, { useEffect, useRef, useState } from 'react';

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  opacity: number;
  isStar: boolean;
  rotation: number;
  rotSpeed: number;
}

/**
 * Passive + active snowfall canvas:
 * - Soft layered snowflakes with gentle sine-wave drift
 * - Actively responds to pointer horizontal position with a gentle winter breeze
 * - Respects prefers-reduced-motion
 */
export const ChristmasSnowfall: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const windTargetRef = useRef<number>(0);
  const windCurrentRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const flakeCount = Math.min(54, Math.max(32, Math.floor(width / 28)));
    const flakes: Snowflake[] = Array.from({ length: flakeCount }, (_, i) => {
      const r = 1.6 + Math.random() * 3.4;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r,
        speedY: 0.35 + (r / 5) * 0.85 + Math.random() * 0.3,
        swayAmp: 0.35 + Math.random() * 0.65,
        swaySpeed: 0.008 + Math.random() * 0.014,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.32 + Math.random() * 0.48,
        isStar: i % 5 === 0 && r > 2.6,
        rotation: Math.random() * Math.PI,
        rotSpeed: (Math.random() - 0.5) * 0.015,
      };
    });

    const drawStarFlake = (f: Snowflake) => {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rotation);
      ctx.strokeStyle = `rgba(182, 214, 232, ${Math.min(0.85, f.opacity + 0.15)})`;
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      const arm = f.r * 1.45;
      for (let k = 0; k < 3; k += 1) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-arm, 0);
        ctx.lineTo(arm, 0);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      windCurrentRef.current += (windTargetRef.current - windCurrentRef.current) * 0.04;

      for (const f of flakes) {
        if (!reducedMotion) {
          f.y += f.speedY;
          f.x += Math.sin(t * f.swaySpeed + f.phase) * f.swayAmp + windCurrentRef.current * (f.r / 3.2);
          f.rotation += f.rotSpeed;

          if (f.y > height + 10) {
            f.y = -10;
            f.x = Math.random() * width;
          }
          if (f.x > width + 12) f.x = -12;
          if (f.x < -12) f.x = width + 12;
        }

        if (f.isStar) {
          drawStarFlake(f);
        } else {
          ctx.beginPath();
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.35);
          grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, f.opacity + 0.2)})`);
          grad.addColorStop(0.55, `rgba(210, 232, 245, ${f.opacity * 0.85})`);
          grad.addColorStop(1, 'rgba(210, 232, 245, 0)');
          ctx.fillStyle = grad;
          ctx.arc(f.x, f.y, f.r * 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const normalized = (e.clientX / Math.max(1, width) - 0.5) * 2; // -1..1
      windTargetRef.current = normalized * 0.85;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[25]"
    />
  );
};

/**
 * Delicate twinkling fairy lights garland along the top edge of the main rounded container.
 * Non-intrusive, pointer-events-none, warm festive palette matching House DOC's alabaster surface.
 */
export const ChristmasGarland: React.FC = () => {
  const bulbs = [
    { cx: 6, cy: 13, color: '#d94848', glow: 'rgba(217,72,72,0.45)', delay: '0s' },
    { cx: 14, cy: 18, color: '#f2b830', glow: 'rgba(242,184,48,0.5)', delay: '0.7s' },
    { cx: 22, cy: 12, color: '#1b8a66', glow: 'rgba(27,138,102,0.45)', delay: '1.3s' },
    { cx: 31, cy: 18, color: '#f7d36a', glow: 'rgba(247,211,106,0.55)', delay: '0.3s' },
    { cx: 40, cy: 13, color: '#d94848', glow: 'rgba(217,72,72,0.45)', delay: '1.7s' },
    { cx: 50, cy: 19, color: '#f2b830', glow: 'rgba(242,184,48,0.5)', delay: '0.9s' },
    { cx: 60, cy: 13, color: '#1b8a66', glow: 'rgba(27,138,102,0.45)', delay: '0.2s' },
    { cx: 69, cy: 18, color: '#d94848', glow: 'rgba(217,72,72,0.45)', delay: '1.4s' },
    { cx: 78, cy: 12, color: '#f7d36a', glow: 'rgba(247,211,106,0.55)', delay: '0.6s' },
    { cx: 86, cy: 18, color: '#1b8a66', glow: 'rgba(27,138,102,0.45)', delay: '1.1s' },
    { cx: 94, cy: 13, color: '#d94848', glow: 'rgba(217,72,72,0.45)', delay: '0.4s' },
  ];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 inset-x-0 h-7 z-[14] overflow-hidden"
    >
      <svg
        viewBox="0 0 1000 28"
        preserveAspectRatio="none"
        className="w-full h-full"
      >
        <path
          d="M 0,4 Q 140,22 260,8 T 500,16 T 740,8 T 1000,6"
          fill="none"
          stroke="#2c5e4b"
          strokeWidth="1.2"
          strokeOpacity="0.35"
        />
      </svg>
      {bulbs.map((b, idx) => (
        <span
          key={idx}
          style={{
            left: `${b.cx}%`,
            top: `${b.cy}px`,
            backgroundColor: b.color,
            boxShadow: `0 0 8px 2px ${b.glow}`,
            animationDelay: b.delay,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 w-[7px] h-[7px] rounded-full animate-christmas-twinkle"
        />
      ))}
    </div>
  );
};

/**
 * Interactive Santa Hat perched on the "H" of "House DOC" on HomePage.
 * Clicking it triggers a joyful bounce + festive star/snowflake burst!
 */
export const SantaHat: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [jiggling, setJiggling] = useState(false);
  const [burstId, setBurstId] = useState(0);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setJiggling(true);
    setBurstId((prev) => prev + 1);
    window.setTimeout(() => setJiggling(false), 620);
  };

  const particles = [
    { dx: -26, dy: -22, char: '❄', color: '#7cc4e8' },
    { dx: -10, dy: -32, char: '✦', color: '#e5a918' },
    { dx: 12, dy: -30, char: '❄', color: '#9cd2ee' },
    { dx: 28, dy: -18, char: '✦', color: '#d94848' },
    { dx: 22, dy: -4, char: '★', color: '#f2b830' },
    { dx: -24, dy: -4, char: '✦', color: '#e5a918' },
  ];

  return (
    <button
      type="button"
      data-no-hover-overlay="true"
      onClick={handleClick}
      title="Buone feste da House DOC!"
      aria-label="Cappello di Natale interattivo"
      className={`group cursor-pointer bg-transparent border-0 p-0 !shadow-none focus:outline-none ${className}`}
    >
      <svg
        viewBox="0 0 72 56"
        className={`w-full h-full drop-shadow-[0_3px_5px_rgba(120,20,20,0.22)] transition-transform duration-200 group-hover:scale-110 ${
          jiggling ? 'animate-santa-bounce' : ''
        }`}
      >
        {/* Main red curved cap */}
        <path
          d="M11 38 C16 14, 38 4, 58 18 C50 18, 43 24, 46 37 Z"
          fill="#c92a2a"
        />
        {/* Subtle shading highlight */}
        <path
          d="M16 34 C21 17, 36 10, 50 16 C40 16, 30 22, 26 35 Z"
          fill="#e03e3e"
          opacity="0.55"
        />
        {/* Pom-pom at the tip */}
        <circle cx="59" cy="20" r="6.8" fill="#ffffff" stroke="#e6ecea" strokeWidth="1" />
        {/* Fluffy white fur cuff */}
        <rect
          x="7"
          y="33"
          width="43"
          height="11.5"
          rx="5.75"
          fill="#ffffff"
          stroke="#e4eae8"
          strokeWidth="1"
        />
      </svg>

      {/* Active festive star/snowflake burst on click */}
      {burstId > 0 && (
        <span
          key={burstId}
          aria-hidden="true"
          className="pointer-events-none absolute top-2 right-1"
        >
          {particles.map((p, i) => (
            <span
              key={i}
              style={
                {
                  '--dx': `${p.dx}px`,
                  '--dy': `${p.dy}px`,
                  color: p.color,
                } as React.CSSProperties
              }
              className="absolute text-[13px] font-bold animate-christmas-burst"
            >
              {p.char}
            </span>
          ))}
        </span>
      )}
    </button>
  );
};
