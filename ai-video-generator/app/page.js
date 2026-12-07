'use client';
import { useState } from 'react';
import { buildPlayerHtml } from '../lib/player';
import YouTubeKit from './components/YouTubeKit';
import { SHORT_MAX_SEC, MIN_SEC, MAX_SEC } from '../lib/config';

const PRESETS = [
  { l: '30 sec', s: 30 }, { l: '1 min', s: 60 }, { l: '3 min', s: 180 },
  { l: '5 min', s: 300 }, { l: '10 min', s: 600 }
];

export default function Home() {
  const [topic, setTopic] = useState('');
  const [secs, setSecs] = useState(60);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [video, setVideo] = useState(null);

  const mode = secs <= SHORT_MAX_SEC ? 'short' : 'long';

  async function generate(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-access-code': code },
        body: JSON.stringify({ topic, durationSec: secs })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Request failed');
      setVideo(j);
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  const html = video ? buildPlayerHtml(video) : '';

  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = (video.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video') + '.html';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <main>
      <h1>AI Explainer Video Generator</h1>
      <p className="sub">Enter a topic and a duration. Short durations make vertical Shorts, longer ones make landscape videos.</p>
      <form onSubmit={generate}>
        <label>Topic
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. How MCP servers work" maxLength={200} required />
        </label>
        <div className="row">
          {PRESETS.map((p) => (
            <button type="button" key={p.s} className={'chip' + (secs === p.s ? ' on' : '')} onClick={() => setSecs(p.s)}>{p.l}</button>
          ))}
        </div>
        <div className="row">
          <label>Custom seconds ({MIN_SEC}–{MAX_SEC})
            <input type="number" min={MIN_SEC} max={MAX_SEC} value={secs} onChange={(e) => setSecs(Number(e.target.value) || MIN_SEC)} />
          </label>
          <span className="badge">Format: {mode === 'short' ? 'Short (vertical 9:16, quick scenes)' : 'Long (landscape 16:9, slower scenes)'}</span>
        </div>
        <label>Access code (only if the site owner set one)
          <input type="password" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <button className="go" disabled={busy}>{busy ? 'Generating…' : 'Generate video'}</button>
        {err && <div className="err">{err}</div>}
      </form>

      {video && (
        <div className="out">
          <iframe
            key={video.title + video.durationSec + video.scenes.length}
            title={video.title}
            srcDoc={html}
            sandbox="allow-scripts"
            style={video.mode === 'short'
              ? { maxWidth: 400, aspectRatio: '400 / 781' }
              : { maxWidth: 960, aspectRatio: '960 / 610' }}
          />
          <button className="chip" onClick={download}>Download HTML</button>
        </div>
      )}
      {video && video.youtube && <YouTubeKit key={video.title + video.durationSec + video.scenes.length} video={video} />}
    </main>
  );
}
