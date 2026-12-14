import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';
import { buildPlayerHtml } from './player.js';

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true
    });

    let stderr = '';

    child.stderr.on('data', data => {
      stderr += data.toString();
    });

    child.on('error', reject);

    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(stderr.slice(-3000)));
    });
  });
}

async function getAudioDuration(file) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      file
    ]);

    let output = '';
    let error = '';

    child.stdout.on('data', d => output += d);
    child.stderr.on('data', d => error += d);

    child.on('error', reject);

    child.on('close', code => {
      const duration = Number(output.trim());

      if (code !== 0 || !Number.isFinite(duration)) {
        reject(new Error(error || 'Unable to read audio duration'));
      } else {
        resolve(duration);
      }
    });
  });
}

async function generateNarration(video, directory) {
  const sceneDuration = video.durationSec / video.scenes.length;
  const audioFiles = [];

  for (let i = 0; i < video.scenes.length; i++) {
    const textFile = path.join(directory, `scene-${i}.txt`);
    const wavFile = path.join(directory, `scene-${i}.wav`);
    const adjustedFile = path.join(directory, `adjusted-${i}.wav`);

    const narration = String(
      video.scenes[i].narration || ''
    ).trim();

    await writeFile(textFile, narration || ' ', 'utf8');

    await run('powershell.exe', [
      '-NoProfile',
      '-File',
      path.join(process.cwd(), 'scripts', 'generate-audio.ps1'),
      '-TextFile',
      textFile,
      '-OutputFile',
      wavFile
    ]);

    const actualDuration = await getAudioDuration(wavFile);

    // Leave a small gap before the next scene.
    const targetDuration = Math.max(0.5, sceneDuration - 0.3);

    const speed = Math.max(1, actualDuration / targetDuration);

    // FFmpeg atempo supports values from 0.5 to 100.
    // Limit extreme speed changes for more understandable speech.
    const tempo = Math.min(speed, 3);

    await run('ffmpeg', [
      '-y',
      '-i', wavFile,
      '-filter:a',
      `atempo=${tempo},apad,atrim=0:${sceneDuration},asetpts=PTS-STARTPTS`,
      '-ar', '44100',
      '-ac', '2',
      adjustedFile
    ]);

    audioFiles.push(adjustedFile);

    console.log(
      `Scene ${i + 1}: narration ${actualDuration.toFixed(2)}s, ` +
      `available ${sceneDuration.toFixed(2)}s`
    );
  }

  const combinedAudio = path.join(directory, 'narration.wav');

  const args = ['-y'];

  for (const file of audioFiles) {
    args.push('-i', file);
  }

  const inputs = audioFiles
    .map((_, i) => `[${i}:a]`)
    .join('');

  args.push(
    '-filter_complex',
    `${inputs}concat=n=${audioFiles.length}:v=0:a=1[out]`,
    '-map', '[out]',
    '-ar', '44100',
    '-ac', '2',
    combinedAudio
  );

  await run('ffmpeg', args);

  return combinedAudio;
}

async function writeFrame(stream, buffer) {
  if (stream.destroyed || stream.writableEnded) {
    throw new Error('FFmpeg input stream closed unexpectedly');
  }

  await new Promise((resolve, reject) => {
    stream.write(buffer, error => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

async function renderSilentVideo(video, directory) {
  const width = video.mode === 'short' ? 540 : 960;
  const height = video.mode === 'short' ? 960 : 540;

  const fps = 30;
  const totalFrames = Math.ceil(video.durationSec * fps);

  const output = path.join(directory, 'silent.mp4');

  const browser = await chromium.launch({
    headless: true
  });

  let ffmpeg;

  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      colorScheme: 'light'
    });

    await page.setContent(buildPlayerHtml(video));

    await page.addStyleTag({
      content: `
        #ctl {
          display: none !important;
        }

        #wrap {
          width: 100%;
        }

        #stage {
          width: ${width}px !important;
          height: ${height}px !important;
        }
      `
    });

    ffmpeg = spawn('ffmpeg', [
  '-hide_banner',
  '-loglevel', 'error',
  '-y',

  '-f', 'image2pipe',
  '-framerate', String(fps),
  '-vcodec', 'png',
  '-i', 'pipe:0',

  '-an',
  '-c:v', 'libx264',
  '-pix_fmt', 'yuv420p',
  '-preset', 'ultrafast',

  '-movflags', '+faststart',

  output
], {
  windowsHide: true,
  stdio: ['pipe', 'ignore', 'pipe']
});

    let stderr = '';

    ffmpeg.stderr.on('data', d => {
      stderr += d.toString();
    });

    let ffmpegProcessError = null;

const ffmpegExit = new Promise((resolve, reject) => {

  ffmpeg.on('error', error => {
    ffmpegProcessError = error;
    reject(error);
  });

  ffmpeg.on('close', (code, signal) => {

    if (code === 0) {
      resolve();
      return;
    }

    reject(
      new Error(
        `FFmpeg failed.\n` +
        `Exit code: ${code}\n` +
        `Signal: ${signal}\n` +
        `Process error: ${ffmpegProcessError?.message || 'none'}\n` +
        `FFmpeg output:\n${stderr || '(empty)'}`
      )
    );
  });
});
    for (let frame = 0; frame < totalFrames; frame++) {
      const timestamp = frame * 1000 / fps;

      await page.evaluate(ms => {
        window.seekTo(ms);
      }, timestamp);

      const screenshot = await page.locator('#stage').screenshot({
        type: 'png',
        animations: 'allow'
      });
      if (frame === 0) {
        console.log('First frame captured successfully');
        console.log('Frame size:', screenshot.length, 'bytes');
        console.log('Resolution:', width, 'x', height);
        console.log('FPS:', fps);
      }

      await writeFrame(ffmpeg.stdin, screenshot);

      if (frame % 150 === 0) {
        console.log(
          `Rendered ${frame}/${totalFrames} frames`
        );
      }
    }

    ffmpeg.stdin.end();

    await ffmpegExit;

    return output;

  } catch (error) {
    if (ffmpeg && !ffmpeg.killed) {
      ffmpeg.kill();
    }

    throw error;

  } finally {
    await browser.close();
  }
}

export async function renderVideo(video) {
  if (
    !video ||
    !Array.isArray(video.scenes) ||
    video.scenes.length === 0 ||
    !Number.isFinite(video.durationSec) ||
    video.durationSec < 1 ||
    video.durationSec > 600
  ) {
    throw new Error('Invalid video data');
  }

  if (process.platform !== 'win32') {
    throw new Error(
      'Local narration currently requires Windows PowerShell.'
    );
  }

  const directory = await mkdtemp(
    path.join(os.tmpdir(), 'ai-video-')
  );

  try {
    console.log('Generating narration...');

    const narrationFile = await generateNarration(
      video,
      directory
    );

    console.log('Rendering video frames...');

    const silentVideo = await renderSilentVideo(
      video,
      directory
    );

    const output = path.join(directory, 'final.mp4');

    console.log('Combining video and narration...');

    await run('ffmpeg', [
      '-y',
      '-i', silentVideo,
      '-i', narrationFile,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-t', String(video.durationSec),
      '-movflags', '+faststart',
      output
    ]);

    const result = await readFile(output);

    console.log('MP4 generated with narration!');

    return result;

  } finally {
    await rm(directory, {
      recursive: true,
      force: true
    });
  }
}