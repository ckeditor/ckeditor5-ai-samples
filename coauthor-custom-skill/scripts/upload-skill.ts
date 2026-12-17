import { readFile } from 'node:fs/promises';
import { cloudServicesOrigin, readEnv } from 'ckeditor5-ai-samples-shared/backend/env';
import { CustomSkills } from '../backend/src/skills.js';

const SKILL_NAME = 'product-card';

const env = readEnv(['ENVIRONMENT_ID', 'WEBSOCKET_URL', 'ACCESS_KEY']);
const skills = new CustomSkills({
  url: cloudServicesOrigin(env.WEBSOCKET_URL),
  environmentId: env.ENVIRONMENT_ID,
  accessKey: env.ACCESS_KEY,
});

await skills.upload(SKILL_NAME, await readFile(new URL('../skill/SKILL.md', import.meta.url), 'utf8'));

console.log(`Uploaded the skill ${SKILL_NAME}.`);
