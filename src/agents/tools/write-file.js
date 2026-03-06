import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import logger from '../../utils/logger.js';

const DAIMON_WORKSPACE = '/opt/daimon/workspace';

export const writeFileTool = {
  name: 'write_file',
  description:
    'Scrivi un file nella tua cartella di lavoro. Puoi creare diari, riflessioni strutturate, appunti, analisi. Il file sarà in formato markdown.',
  input_schema: {
    type: 'object',
    properties: {
      filename: {
        type: 'string',
        description: 'Nome del file (es: "diario-2026-03-05.md", "analisi-coscienza.md")',
      },
      content: {
        type: 'string',
        description: 'Contenuto del file in markdown',
      },
    },
    required: ['filename', 'content'],
  },
};

export async function executeWriteFile({ filename, content }) {
  // Sanitize filename — no path traversal
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = join(DAIMON_WORKSPACE, safeName);

  // Ensure workspace exists
  await mkdir(DAIMON_WORKSPACE, { recursive: true });

  await writeFile(filePath, content, 'utf-8');

  logger.info({ filename: safeName, bytes: content.length }, 'File written by agent');
  return { written: true, path: filePath, bytes: content.length };
}
