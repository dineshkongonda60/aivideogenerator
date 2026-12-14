import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { renderVideo } from '../lib/video-renderer.js';

async function main() {
  console.log('Starting GitHub video rendering...');

  const inputPath = path.join(
    process.cwd(),
    'video-input.json'
  );

  const outputDirectory = path.join(
    process.cwd(),
    'output'
  );

  await mkdir(outputDirectory, {
    recursive: true
  });

  const video = JSON.parse(
    await readFile(inputPath, 'utf8')
  );

  console.log('Title:', video.title);
  console.log('Duration:', video.durationSec);

  const buffer = await renderVideo(video);

  const outputPath = path.join(
    outputDirectory,
    'published-video.mp4'
  );

  await writeFile(outputPath, buffer);

  console.log('Video saved:', outputPath);
}

main().catch(error => {
  console.error('Rendering failed:', error);
  process.exit(1);
});