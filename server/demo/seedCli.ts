import { DEFAULT_DEMO_PORT } from '../runner/config.ts';
import { seedDemo } from './seed.ts';

/** `npm run demo:seed` (the service must be running: `npm run dev`). */
const apiPort = Number(process.env.JOURNEYLEDGER_PORT ?? 8787);
const demoPort = Number(process.env.JOURNEYLEDGER_DEMO_PORT ?? DEFAULT_DEMO_PORT);

try {
  const result = await seedDemo(
    `http://127.0.0.1:${apiPort}`,
    `http://127.0.0.1:${demoPort}`,
  );
  console.log(
    result.projectCreated ? 'Added the demo project.' : 'Demo project already exists.',
  );
  for (const name of result.journeysCreated) console.log(`Added journey: ${name}`);
  for (const name of result.journeysSkipped) console.log(`Already present: ${name}`);
} catch (error) {
  console.error(
    `Could not add the demo examples: ${(error as Error).message}\n` +
      'Is the service running? Start it with "npm run dev" and try again.',
  );
  process.exit(1);
}
