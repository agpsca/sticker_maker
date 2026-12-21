import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';

const expectedLinuxX64 = 'e7e7fb30477f717e6f55f9180a70386c62677ef8a4d4d1a5d948f4098aa3eb99';

async function main() {
  if (!ffmpegPath) throw new Error('O executável do FFmpeg não foi instalado.');
  if (process.platform === 'linux' && process.arch === 'x64') {
    const digest = createHash('sha256').update(await readFile(ffmpegPath)).digest('hex');
    if (digest !== expectedLinuxX64) throw new Error(`Checksum inesperado do FFmpeg: ${digest}`);
  } else {
    console.warn(`Checksum do FFmpeg não cadastrado para ${process.platform}-${process.arch}.`);
  }

  const result = spawnSync(ffmpegPath, ['-hide_banner', '-encoders'], {
    encoding: 'utf8',
    timeout: 5000,
  });
  if (result.status !== 0 || !result.stdout.includes('libopus')) {
    throw new Error('O FFmpeg instalado não oferece o encoder libopus.');
  }
  console.log('FFmpeg verificado: executável íntegro e libopus disponível.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
