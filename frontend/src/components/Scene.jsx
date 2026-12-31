import { useEffect, useRef, useState } from "react";

const SKIES = {
  summer: { day: ["#14528a", "#8a6425"], evening: ["#43246b", "#e8663d"], night: ["#050a24", "#1b3a5c"] },
  monsoon: { day: ["#263f4f", "#45646a"], evening: ["#2b2d4f", "#80566b"], night: ["#060d17", "#1c2f3d"] },
  autumn: { day: ["#27496b", "#83552f"], evening: ["#3d1f4a", "#b5502f"], night: ["#0d0a1f", "#3a2438"] },
  winter: { day: ["#2f567a", "#557590"], evening: ["#2c3563", "#a5708c"], night: ["#040916", "#1e3550"] },
  spring: { day: ["#215c82", "#775a7d"], evening: ["#48306b", "#d9707f"], night: ["#0a0c26", "#32305a"] },
};

// colour, count, smallest size, size range, fall speed, sideways drift
const PARTICLES = {
  summer: ["#ffe58a", 35, 1.5, 2, -0.15, 0.6],
  monsoon: ["#bcd8ea", 140, 0.6, 0.6, 7, -0.4],
  autumn: ["#e8933f", 35, 3, 4, 0.8, 1.2],
  winter: ["#ffffff", 110, 1, 2.5, 0.6, 0.5],
  spring: ["#ffc2d4", 45, 2.5, 3, 0.7, 1],
};

// Month order, January first
const BY_MONTH = ["winter", "spring", "spring", "summer", "summer", "summer",
  "monsoon", "monsoon", "monsoon", "autumn", "autumn", "winter"];

function auto() {
  const d = new Date();
  const h = d.getHours();
  return {
    season: BY_MONTH[d.getMonth()],
    time: h >= 5 && h < 17 ? "day" : h >= 17 && h < 19 ? "evening" : "night",
  };
}

function saved() {
  try {
    return JSON.parse(localStorage.getItem("scene")) || {};
  } catch {
    return {};
  }
}

export default function Scene() {
  const canvas = useRef(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(() => ({ season: "auto", time: "auto", motion: true, ...saved() }));
  const [now, setNow] = useState(auto);

  const season = choice.season === "auto" ? now.season : choice.season;
  const time = choice.time === "auto" ? now.time : choice.time;

  useEffect(() => {
    const timer = setInterval(() => setNow(auto()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("scene", JSON.stringify(choice));
    } catch {
      // the choice is just not remembered
    }
  }, [choice]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el.getContext("2d");
    const [color, count, min, range, fall, drift] = PARTICLES[season];
    const still = !choice.motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame;
    let dots = [];
    function resize() {
      el.width = window.innerWidth;
      el.height = window.innerHeight;
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * el.width,
        y: Math.random() * el.height,
        r: min + Math.random() * range,
        phase: Math.random() * 6.28,
      }));
      if (still) draw(0);
    }
    function draw(t) {
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.globalAlpha = 0.6;
      for (const p of dots) {
        p.y += fall;
        p.x += drift * Math.sin(t / 1200 + p.phase);
        if (p.y > el.height) p.y = 0;
        if (p.y < 0) p.y = el.height;
        ctx.beginPath();
        if (season === "monsoon") {
          ctx.lineWidth = p.r;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 2, p.y + 14);
          ctx.stroke();
        } else {
          const flat = season === "autumn" || season === "spring" ? 0.55 : 1;
          ctx.ellipse(p.x, p.y, p.r, p.r * flat, p.phase + t / 2000, 0, 6.28);
          ctx.fill();
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    }
    resize();
    if (!still) frame = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [season, choice.motion]);

  const [top, bottom] = SKIES[season][time];
  const field = "rounded-md border border-line bg-[#0e1a24] px-2 py-1 capitalize";

  return (
    <>
      <div className="fixed inset-0 -z-10" style={{ background: `linear-gradient(${top}, ${bottom})` }}>
        <canvas ref={canvas} />
      </div>
      <div className="fixed right-3 bottom-3 z-20 flex items-center gap-2 text-[12px]">
        {open && (
          <>
            {[["season", Object.keys(SKIES)], ["time", ["day", "evening", "night"]]].map(([key, list]) => (
              <select
                key={key}
                aria-label={key}
                value={choice[key]}
                onChange={(e) => setChoice({ ...choice, [key]: e.target.value })}
                className={field}
              >
                <option value="auto">Auto {key}</option>
                {list.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            ))}
            <button onClick={() => setChoice({ ...choice, motion: !choice.motion })} className={field}>
              Motion {choice.motion ? "on" : "off"}
            </button>
          </>
        )}
        <button onClick={() => setOpen(!open)} className={field}>Scene</button>
      </div>
    </>
  );
}
