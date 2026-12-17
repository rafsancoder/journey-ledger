import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
} from 'three';
import { useEffect, useRef } from 'react';

/**
 * Decorative 3D scene for the Overview page (Day 20): two floating "screenshots" of the same page,
 * a check mark on one, a ring around the part that changed on the other, and a report sheet.
 * It is drawn from code (no images, no network) and carries no information: the real results are
 * always shown as text below it. It stops when the tab is hidden or the scene is off screen, draws
 * one still frame when the person asked for reduced motion, and is skipped without WebGL.
 */

function pageTexture(accent: string, changed: boolean): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 640, 400);
    g.fillStyle = '#e8edf6';
    g.fillRect(0, 0, 640, 44);
    ['#f87171', '#fbbf24', '#4ade80'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(26 + i * 26, 22, 7, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = accent;
    g.fillRect(60, 90, 260, 30); // heading
    g.fillStyle = '#cbd5e1';
    g.fillRect(60, 140, 400, 14);
    g.fillRect(60, 166, 340, 14);
    g.fillStyle = changed ? '#ea580c' : '#1d4ed8';
    g.fillRect(60, 230, 170, 54); // the button
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export default function HeroScene() {
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // no WebGL: the page simply shows no scene
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.setAttribute('aria-hidden', 'true');
    el.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(0, 0.3, 7.6);
    scene.add(new AmbientLight(0xffffff, 1.6));
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 5, 6);
    scene.add(sun);

    const disposables: { dispose(): void }[] = [];
    const track = <T extends { dispose(): void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const world = new Group();
    scene.add(world);
    const panelGeometry = track(new BoxGeometry(3.2, 2, 0.12));
    const makePanel = (accent: string, changed: boolean, x: number, rotY: number) => {
      const face = track(
        new MeshBasicMaterial({ map: track(pageTexture(accent, changed)) }),
      );
      const edge = track(new MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }));
      const panel = new Mesh(panelGeometry, [edge, edge, edge, edge, face, edge]);
      panel.position.set(x, 0, 0);
      panel.rotation.y = rotY;
      world.add(panel);
      return panel;
    };
    const panelA = makePanel('#0f172a', false, -2, 0.35);
    const panelB = makePanel('#0f172a', true, 2, -0.35);

    // A check mark above panel A (two bars) and a ring around the changed button on panel B.
    const green = track(
      new MeshStandardMaterial({ color: 0x16a34a, roughness: 0.3, metalness: 0.1 }),
    );
    const barGeometry = track(new BoxGeometry(0.2, 0.7, 0.18));
    const tick = new Group();
    const short = new Mesh(barGeometry, green);
    short.scale.y = 0.55;
    short.rotation.z = 0.78;
    short.position.set(-0.2, -0.12, 0);
    const long = new Mesh(barGeometry, green);
    long.rotation.z = -0.78;
    long.position.set(0.12, 0.02, 0);
    tick.add(short, long);
    tick.position.set(-2, 1.55, 0.5);
    world.add(tick);

    const ringMaterial = track(
      new MeshStandardMaterial({ color: 0xea580c, roughness: 0.35 }),
    );
    const ring = new Mesh(track(new TorusGeometry(0.42, 0.045, 12, 40)), ringMaterial);
    ring.position.set(2 - 0.53, -0.45, 0.2);
    ring.rotation.y = -0.35;
    world.add(ring);

    const sheet = new Mesh(
      track(new PlaneGeometry(1.5, 1.9)),
      track(new MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })),
    );
    sheet.position.set(0, -0.2, 0.9);
    sheet.rotation.set(-0.08, 0, 0.06);
    world.add(sheet);
    const lineMaterial = track(new MeshBasicMaterial({ color: 0x94a3b8 }));
    const lineGeometry = track(new PlaneGeometry(1.1, 0.09));
    for (let i = 0; i < 5; i++) {
      const line = new Mesh(lineGeometry, lineMaterial);
      line.position.set(0, 0.6 - i * 0.28, 0.01);
      sheet.add(line);
    }

    const pointer = { x: 0, y: 0 };
    const onMove = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      pointer.x = ((event.clientX - box.left) / box.width - 0.5) * 2;
      pointer.y = ((event.clientY - box.top) / box.height - 0.5) * 2;
    };
    el.addEventListener('pointermove', onMove);

    const resize = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width === 0 || height === 0) return;
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = width / height;
      camera.fov = width < 520 ? 48 : 35;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    observer.observe(el);
    resize();

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let visible = true;
    const draw = (now: number) => {
      const t = still ? 0 : now / 1000;
      world.rotation.y += (pointer.x * 0.25 - world.rotation.y) * (still ? 0 : 0.05);
      world.rotation.x += (pointer.y * 0.12 - world.rotation.x) * (still ? 0 : 0.05);
      panelA.position.y = Math.sin(t * 0.9) * 0.1;
      panelB.position.y = Math.sin(t * 0.9 + 1.4) * 0.1;
      tick.position.y = 1.55 + Math.sin(t * 1.3) * 0.08;
      ring.rotation.z = t * 0.6;
      sheet.position.y = -0.2 + Math.sin(t * 0.7 + 0.6) * 0.07;
      renderer.render(scene, camera);
    };
    const loop = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      draw(now);
      frame = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (still) {
        draw(0);
      } else if (frame === 0 && visible && !document.hidden) {
        frame = requestAnimationFrame(loop);
      }
    };
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      kick();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', kick);
    kick();

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', kick);
      el.removeEventListener('pointermove', onMove);
      io.disconnect();
      observer.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="h-full w-full" />;
}
