import { SHORT_MAX_SEC, MIN_SEC, MAX_SEC } from '../../../lib/config';

export const maxDuration = 60; // seconds (Vercel function limit)

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const j = (obj, status = 200) => Response.json(obj, { status });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'scenes', 'youtube'],
  properties: {
    title: { type: 'string' },
    youtube: {
      type: 'object',
      additionalProperties: false,
      required: ['titles', 'description', 'tags', 'thumbnailHeadline', 'thumbnailSubtext'],
      properties: {
        titles: { type: 'array', items: { type: 'string' } },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        thumbnailHeadline: { type: 'string' },
        thumbnailSubtext: { type: 'string' }
      }
    },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['heading', 'text', 'points', 'narration'],
        properties: {
          heading: { type: 'string' },
          text: { type: 'string' },
          points: { type: 'array', items: { type: 'string' } },
          narration: { type: 'string' }
        }
      }
    }
  }
};

export async function POST(req) {
  try {
    const key = process.env.OPENAI_API_KEY;
    if (!key) return j({ error: 'OPENAI_API_KEY is not set on the server.' }, 500);
    if (process.env.ACCESS_CODE && req.headers.get('x-access-code') !== process.env.ACCESS_CODE) {
      return j({ error: 'Invalid access code.' }, 401);
    }

    const body = await req.json();
    const topic = String(body.topic || '').trim().slice(0, 200);
    if (topic.length < 3) return j({ error: 'Please enter a topic.' }, 400);

    // Duration decides the format: short = vertical + quick scenes, long = landscape + slower scenes.
    const durationSec = clamp(Math.round(Number(body.durationSec) || 60), MIN_SEC, MAX_SEC);
    const mode = durationSec <= SHORT_MAX_SEC ? 'short' : 'long';
    const n = clamp(Math.round(durationSec / (mode === 'short' ? 6 : 25)), 3, 24);
    const segSec = durationSec / n;
    const words = Math.round(segSec * 2.2); // spoken words that fit one scene
    const textWords = mode === 'short' ? 8 : 16;
    const pointCount = mode === 'short' ? 3 : 4;

    const system =
      'You write scripts for animated explainer videos. Return JSON that matches the schema. ' +
      'Rules: exactly ' + n + ' scenes. Scene 1 is a hook/intro; the last scene is a short wrap-up. ' +
      'Each scene: "heading" at most 6 words; "text" one sentence of at most ' + textWords + ' words; ' +
      '"points" exactly ' + pointCount + ' phrases of at most 4 words each; ' +
      '"narration" about ' + words + ' words, written to be spoken aloud (no emojis, markdown or symbols). ' +
      'Be accurate. Do not invent statistics, quotes, prices or dates; if unsure, stay general. ' +
      'Also fill "youtube": exactly 5 distinct "titles" of at most 70 characters, each with a different angle ' +
      '(curiosity, how-to, benefit, number or question, direct); "description" of 2 to 3 sentences summarising the video ' +
      'plus a one-line call to action, with no hashtags and no timestamps; 15 to 20 "tags" of 1 to 3 words each without # ; ' +
      '"thumbnailHeadline" of 2 to 4 punchy words; "thumbnailSubtext" of at most 6 words. ' +
      'Write in the same language as the topic.';

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: 'Topic: ' + topic + '\nFormat: ' + mode + ' video, about ' + durationSec + ' seconds.' }
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'video_script', strict: true, schema: SCHEMA } }
      })
    });

    const data = await res.json();
    if (!res.ok) return j({ error: data?.error?.message || 'OpenAI request failed.' }, 502);

    const script = JSON.parse(data.choices[0].message.content);
    const scenes = (script.scenes || []).slice(0, 24).map((s) => ({
      heading: String(s.heading || '').slice(0, 80),
      text: String(s.text || '').slice(0, 200),
      points: (s.points || []).slice(0, 5).map((p) => String(p).slice(0, 40)),
      narration: String(s.narration || '').slice(0, 900)
    }));
    if (!scenes.length) return j({ error: 'The model returned no scenes. Try again.' }, 502);

    // YouTube kit: titles, description (with chapters for long videos), tags, thumbnail text
    const yt = script.youtube || {};
    const title = String(script.title || topic).slice(0, 100);
    const fmtT = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    const tags = [];
    let tagLen = 0;
    for (const t of yt.tags || []) {
      const tag = String(t).replace(/^#/, '').trim().slice(0, 60);
      if (!tag || tagLen + tag.length + 1 > 450) continue; // YouTube allows about 500 characters in total
      tags.push(tag);
      tagLen += tag.length + 1;
    }
    const titles = (yt.titles || []).map((t) => String(t).trim().slice(0, 100)).filter(Boolean).slice(0, 5);
    let description = String(yt.description || '').trim().slice(0, 1500);
    const seg = durationSec / scenes.length;
    if (mode === 'long' && scenes.length >= 3 && seg >= 10) {
      description += '\n\nChapters:\n' + scenes.map((s, i) => fmtT(i * seg) + ' ' + s.heading).join('\n');
    }
    const hashtags = (mode === 'short' ? ['Shorts'] : [])
      .concat(tags.map((t) => t.replace(/[^A-Za-z0-9]/g, '')))
      .filter(Boolean).slice(0, 3).map((h) => '#' + h);
    if (hashtags.length) description += '\n\n' + hashtags.join(' ');

    return j({
      mode, durationSec, title, scenes,
      youtube: {
        titles: titles.length ? titles : [title],
        description,
        tags,
        thumbnailHeadline: String(yt.thumbnailHeadline || title).slice(0, 40),
        thumbnailSubtext: String(yt.thumbnailSubtext || '').slice(0, 60)
      }
    });
  } catch (e) {
    return j({ error: 'Something went wrong: ' + e.message }, 500);
  }
}
