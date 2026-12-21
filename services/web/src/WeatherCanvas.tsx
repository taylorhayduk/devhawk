import { useEffect, useRef } from "react";
import { drawScene, STILL_SECONDS, type SceneInput } from "./scenes";

/** The weather, filling the window behind the page. */
export function WeatherCanvas({ weather }: { weather: SceneInput }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { scene, isDay, intensity, windMph } = weather;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    function draw(seconds: number) {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      // Above 2 the extra pixels cost time and can't be seen in soft shapes.
      const ratio = Math.min(devicePixelRatio, 2);
      const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawScene(ctx, width, height, { scene, isDay, intensity, windMph }, seconds);
    }
    function animate(now: number) {
      draw(now / 1000);
      frame = requestAnimationFrame(animate);
    }
    function start() {
      cancelAnimationFrame(frame);
      if (reducedMotion.matches) draw(STILL_SECONDS);
      else frame = requestAnimationFrame(animate);
    }
    // Animation notices a new size on its next frame. A still picture has to be redrawn.
    function resized() {
      if (reducedMotion.matches) draw(STILL_SECONDS);
    }

    start();
    reducedMotion.addEventListener("change", start);
    addEventListener("resize", resized);
    return () => {
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", start);
      removeEventListener("resize", resized);
    };
  }, [scene, isDay, intensity, windMph]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-scene={`${scene}-${isDay ? "day" : "night"}`}
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", zIndex: -1 }}
    />
  );
}
