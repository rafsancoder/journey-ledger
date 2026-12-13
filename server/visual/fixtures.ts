import pngjs from 'pngjs';

const { PNG } = pngjs;

export type Rgba = [number, number, number, number];

/** A small synthetic PNG: a flat colour, optionally with one filled rectangle. */
export function makePng(
  width: number,
  height: number,
  background: Rgba = [255, 255, 255, 255],
  rect?: { x: number; y: number; w: number; h: number; color: Rgba },
): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside =
        rect !== undefined &&
        x >= rect.x &&
        x < rect.x + rect.w &&
        y >= rect.y &&
        y < rect.y + rect.h;
      const color = inside && rect ? rect.color : background;
      png.data.set(color, (y * width + x) * 4);
    }
  }
  return PNG.sync.write(png);
}
