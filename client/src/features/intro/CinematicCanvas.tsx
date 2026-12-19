import { useEffect, useRef } from "react";

interface CinematicCanvasProps {
  scene: 1 | 2 | 3 | 4 | 5;
  reducedMotion: boolean;
  isMobile: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  alpha: number;
  hue: number;
  nodeIndex: number;
}

const NODE_TARGETS = [
  { nx: -0.28, ny: -0.18 },
  { nx: 0.26, ny: -0.2 },
  { nx: -0.34, ny: 0.14 },
  { nx: 0.32, ny: 0.15 },
  { nx: 0.0, ny: -0.28 },
  { nx: -0.14, ny: 0.02 },
  { nx: 0.15, ny: 0.03 },
  { nx: 0.0, ny: 0.25 }
];

const NODE_EDGES: Array<[number, number]> = [
  [0, 4],
  [1, 4],
  [0, 5],
  [5, 6],
  [1, 6],
  [2, 5],
  [3, 6],
  [5, 7],
  [6, 7],
  [4, 5],
  [4, 6]
];

export function CinematicCanvas({ scene, reducedMotion, isMobile }: CinematicCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const count = isMobile ? 34 : 76;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: (Math.random() - 0.5) * width,
      y: (Math.random() - 0.5) * height,
      z: Math.random() * 600 + 80,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      vz: -0.45 - Math.random() * 0.4,
      size: Math.random() * 2 + 1,
      alpha: Math.random() * 0.55 + 0.25,
      hue: Math.random() > 0.4 ? 158 : 172,
      nodeIndex: idx < NODE_TARGETS.length ? idx : -1
    }));

    const renderFrame = () => {
      const currentScene = sceneRef.current;
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;

      // Subtle central mint/teal ambient glow
      const glowRadius = Math.min(width, height) * (currentScene >= 3 ? 0.52 : 0.38);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
      grad.addColorStop(0, currentScene >= 3 ? "rgba(52, 211, 153, 0.16)" : "rgba(16, 185, 129, 0.11)");
      grad.addColorStop(0.55, "rgba(15, 118, 110, 0.05)");
      grad.addColorStop(1, "rgba(10, 13, 12, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const nodePositions: Array<{ x: number; y: number }> = [];

      for (const p of particles) {
        if (!reducedMotion) {
          if (currentScene === 1) {
            p.x += p.vx;
            p.y += p.vy;
            p.z += p.vz;
            if (p.z < 40) p.z = 680;
          } else if (currentScene === 2) {
            // Converge gently toward center highlight
            p.x += (0 - p.x) * 0.012 + p.vx * 0.4;
            p.y += (0 - p.y) * 0.012 + p.vy * 0.4;
            p.z += (260 - p.z) * 0.015;
          } else if (currentScene >= 3 && p.nodeIndex >= 0) {
            const target = NODE_TARGETS[p.nodeIndex];
            const tx = target.nx * Math.min(width * 0.72, 680);
            const ty = target.ny * Math.min(height * 0.65, 460);
            p.x += (tx - p.x) * 0.05;
            p.y += (ty - p.y) * 0.05;
            p.z += (220 - p.z) * 0.05;
          } else {
            p.x += p.vx * 0.45;
            p.y += p.vy * 0.45;
          }
        } else if (currentScene >= 3 && p.nodeIndex >= 0) {
          const target = NODE_TARGETS[p.nodeIndex];
          p.x = target.nx * Math.min(width * 0.72, 680);
          p.y = target.ny * Math.min(height * 0.65, 460);
          p.z = 220;
        }

        const scale = 320 / Math.max(80, p.z);
        const sx = cx + p.x * scale;
        const sy = cy + p.y * scale;
        const radius = Math.max(1, p.size * scale * (p.nodeIndex >= 0 && currentScene >= 3 ? 2.2 : 1));

        if (p.nodeIndex >= 0) {
          nodePositions[p.nodeIndex] = { x: sx, y: sy };
        }

        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 78%, 68%, ${p.alpha})`;
        ctx.fill();
      }

      // Draw glowing mint/teal knowledge connections in Scene 3 & 4
      if (currentScene === 3 || currentScene === 4) {
        ctx.lineWidth = currentScene === 3 ? 1.25 : 0.85;
        ctx.strokeStyle =
          currentScene === 3 ? "rgba(52, 211, 153, 0.42)" : "rgba(45, 212, 191, 0.22)";
        for (const [a, b] of NODE_EDGES) {
          const pa = nodePositions[a];
          const pb = nodePositions[b];
          if (!pa || !pb) continue;
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        }
      }

      if (!reducedMotion) {
        animId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      window.removeEventListener("resize", resize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [isMobile, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}
