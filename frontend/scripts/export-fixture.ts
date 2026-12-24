import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSampleHouseScene } from '../src/scene/sampleHouse';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '..', '..', 'backend', 'src', 'test', 'resources', 'fixtures', 'sample-house.json');

const sample = createSampleHouseScene();
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(sample, null, 2)}\n`, 'utf8');
console.log(`Wrote sample house fixture to ${outPath}`);
