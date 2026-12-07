'use client';
import { useEffect, useRef, useState } from 'react';

const THEMES = [
  { name: 'Sunset', a: '#d97757', b: '#7a2e1d', fg: '#ffffff' },
  { name: 'Ocean', a: '#2563eb', b: '#0b1f4d', fg: '#ffffff' },
  { name: 'Forest', a: '#16a34a', b: '#063b1c', fg: '#ffffff' },
  { name: 'Violet', a: '#8b5cf6', b: '#2a1269', fg: '#ffffff' },
  { name: 'Contrast', a: '#3a3a3a', b: '#0a0a0a', fg: '#fde047' }
];

const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';

function draw(canvas, { headline, sub, theme, w, h }) {
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, theme.a);
  g.addColorStop(1, theme.b);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  c.globalAlpha = 0.12;
  c.fillStyle = '#ffffff';
  c.beginPath(); c.arc(w * 0.9, h * 0.1, Math.min(w, h) * 0.4, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(w * 0.05, h * 0.95, Math.min(w, h) * 0.3, 0, Math.PI * 2); c.fill();
  c.globalAlpha = 1;

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const maxW = w * 0.84;
  const words = headline.toUpperCase().split(/\s+/).filter(Boolean);
  let size = Math.min(w, h) * 0.28;
  let lines = [];
  for (; size > 20; size -= 4) {
    c.font = '900 ' + size + 'px ' + FONT;
    lines = [];
    let line = '';
    for (const wd of words) {
      const t = line ? line + ' ' + wd : wd;
      if (c.measureText(t).width > maxW && line) { lines.push(line); line = wd; } else line = t;
    }
    if (line) lines.push(line);
    if (lines.length <= 3 && lines.every((l) => c.measureText(l).width <= maxW) && lines.length * size * 1.1 <= h * 0.6) break;
  }
  const lh = size * 1.1;
  const top = h * (sub ? 0.45 : 0.5) - (lines.length * lh) / 2;
  c.fillStyle = theme.fg;
  c.shadowColor = 'rgba(0,0,0,.45)';
  c.shadowBlur = size * 0.12;
  c.shadowOffsetY = size * 0.05;
  lines.forEach((l, i) => c.fillText(l, w / 2, top + lh * (i + 0.5)));
  c.shadowColor = 'transparent';
  if (sub) {
    c.font = '600 ' + Math.min(w, h) * 0.09 + 'px ' + FONT;
    c.globalAlpha = 0.9;
    c.fillText(sub, w / 2, h * 0.86, maxW);
    c.globalAlpha = 1;
  }
}

export default function YouTubeKit({ video }) {
  const yt = video.youtube;
  const portrait = video.mode === 'short';
  const W = portrait ? 1080 : 1280;
  const H = portrait ? 1920 : 720;
  const [headline, setHeadline] = useState(yt.thumbnailHeadline);
  const [sub, setSub] = useState(yt.thumbnailSubtext);
  const [ti, setTi] = useState(0);
  const [desc, setDesc] = useState(yt.description);
  const [copied, setCopied] = useState('');
  const ref = useRef(null);
  const tagsText = yt.tags.join(', ');

  useEffect(() => {
    if (ref.current) draw(ref.current, { headline, sub, theme: THEMES[ti], w: W, h: H });
  }, [headline, sub, ti, W, H]);

  async function copy(label, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    } catch (e) { /* clipboard blocked */ }
  }

  function download() {
    ref.current.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = 'thumbnail-' + W + 'x' + H + '.png';
      a.click();
      URL.revokeObjectURL(a.href);
    }, 'image/png');
  }

  const CopyBtn = ({ id, text }) => (
    <button type="button" className="chip" onClick={() => copy(id, text)}>{copied === id ? 'Copied ✓' : 'Copy'}</button>
  );

  return (
    <section className="kit">
      <h2>YouTube kit</h2>

      <div className="block">
        <h3>Title options</h3>
        {yt.titles.map((t, i) => (
          <div className="trow" key={i}>
            <span>{t} <em>({t.length})</em></span>
            <CopyBtn id={'t' + i} text={t} />
          </div>
        ))}
      </div>

      <div className="block">
        <div className="hrow"><h3>Description</h3><CopyBtn id="d" text={desc} /></div>
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={10} />
      </div>

      <div className="block">
        <div className="hrow"><h3>Tags <em>({tagsText.length}/500 characters)</em></h3><CopyBtn id="g" text={tagsText} /></div>
        <p className="tags">{tagsText}</p>
      </div>

      <div className="block">
        <h3>Thumbnail <em>({W}×{H} PNG)</em></h3>
        <canvas ref={ref} style={{ width: '100%', maxWidth: portrait ? 270 : 640, height: 'auto', borderRadius: 10, border: '1px solid var(--line)' }} />
        <label>Headline<input value={headline} maxLength={40} onChange={(e) => setHeadline(e.target.value)} /></label>
        <label>Subtext<input value={sub} maxLength={60} onChange={(e) => setSub(e.target.value)} /></label>
        <div className="row">
          {THEMES.map((t, i) => (
            <button type="button" key={t.name} className={'chip' + (ti === i ? ' on' : '')} onClick={() => setTi(i)}>{t.name}</button>
          ))}
        </div>
        <button type="button" className="go" onClick={download}>Download thumbnail (PNG)</button>
      </div>
    </section>
  );
}
