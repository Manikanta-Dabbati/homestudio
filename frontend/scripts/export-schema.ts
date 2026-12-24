import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { SceneSchema } from '../src/scene/schema';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '..', '..', 'backend', 'src', 'main', 'resources', 'scene.schema.json');

const jsonSchema = z.toJSONSchema(SceneSchema);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(jsonSchema, null, 2)}\n`, 'utf8');
console.log(`Wrote JSON Schema to ${outPath}`);
