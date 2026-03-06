import { writeFile, readFile, unlink, mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import logger from '../../utils/logger.js';

const execFileAsync = promisify(execFile);
const SANDBOX_DIR = '/opt/daimon/sandbox';

export const codeExecuteTool = {
  name: 'code_execute',
  description:
    'Esegui un piccolo script Node.js in sandbox. Utile per calcoli, analisi dati, generare testo strutturato. Lo script viene eseguito in un processo isolato con timeout di 10 secondi.',
  input_schema: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description: 'Codice JavaScript (Node.js) da eseguire. Usa console.log per output.',
      },
      description: {
        type: 'string',
        description: 'Breve descrizione di cosa fa il codice',
      },
    },
    required: ['code'],
  },
};

export async function executeCodeExecute({ code, description = '' }) {
  logger.debug({ description, codeLength: code.length }, 'Executing sandboxed code');

  await mkdir(SANDBOX_DIR, { recursive: true });

  const scriptId = randomUUID().slice(0, 8);
  const scriptPath = join(SANDBOX_DIR, `daimon_${scriptId}.mjs`);

  try {
    // Write script to temp file
    await writeFile(scriptPath, code, 'utf-8');

    // Execute with timeout and limited env
    const { stdout, stderr } = await execFileAsync('node', [scriptPath], {
      timeout: 10000,
      maxBuffer: 1024 * 256, // 256KB output max
      cwd: SANDBOX_DIR,
      env: { NODE_ENV: 'sandbox', PATH: process.env.PATH },
    });

    logger.info({ scriptId, description, stdoutLen: stdout.length }, 'Code executed');
    return {
      success: true,
      stdout: stdout.slice(0, 4000),
      stderr: stderr ? stderr.slice(0, 1000) : null,
    };
  } catch (err) {
    logger.error({ scriptId, error: err.message }, 'Code execution failed');
    return {
      success: false,
      error: err.message,
      stdout: err.stdout?.slice(0, 2000) || null,
      stderr: err.stderr?.slice(0, 1000) || null,
    };
  } finally {
    // Clean up
    try { await unlink(scriptPath); } catch (_) {}
  }
}
