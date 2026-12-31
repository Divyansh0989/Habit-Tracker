/**
 * Vercel Serverless Function: POST /api/parse-dump
 * Sequential free-tier AI fallback router: Groq -> Gemini -> OpenRouter -> local fallback.
 * Never exposes API keys to the client.
 */

const SYSTEM_PROMPT = `You extract structured schedule blocks and daily log metrics from messy user text.
Return ONLY valid JSON matching this exact schema (no markdown, no explanation):
{
  "time_blocks": [{ "title": "string", "day_of_week": 0, "start_hour": 7, "duration_hours": 1, "category": "body" }],
  "daily_log": { "sleep_hours": null, "water_delta": 0, "reading_delta": 0, "damage_report": null },
  "summary": "Short 1-line summary of what was extracted"
}
Rules:
- "title": Clean 1–4 word action title in Title Case (e.g. "Study Chemistry", "Walk", "Read"). Strip ALL filler words (uh, um, maybe, then, ig, I would like to, gotta, around, etc.) and merge follow-up clarifications like "study at 4 pm, maybe chemistry" into "Study Chemistry".
- day_of_week: integer 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun. Resolve "today" and "tomorrow" relative to todayIso.
- start_hour: numeric between 5 and 23 (clamp anything below 5 to 5).
- duration_hours: numeric between 0.5 and 4 (default 1).
- category: one of "work", "body", "recovery", "burden".
- sleep_hours: number 0-12 or null if not mentioned.
- water_delta: integer glasses drunk or 0 if not mentioned.
- reading_delta: integer pages read or 0 if not mentioned.
- damage_report: short honest reflection string or null if not mentioned.`

function withTimeout(ms) {
  const controller = new AbortController()
  const id = setTimeout(() => controller.abort(), ms)
  return { signal: controller.signal, clear: () => clearTimeout(id) }
}

function tryParseJson(raw) {
  if (typeof raw !== 'string') return null
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
  try {
    const parsed = JSON.parse(cleaned)
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.time_blocks)) {
      return parsed
    }
  } catch {
    return null
  }
  return null
}

async function callGroq(userPrompt) {
  const key = process.env.GROQ_API_KEY
  if (!key) return null
  const t = withTimeout(6000)
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        response_format: { type: 'json_object' },
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: t.signal,
    })
    if (!res.ok) {
      console.warn(`[parse-dump] Groq failed with status ${res.status}`)
      return null
    }
    const data = await res.json()
    const content = data?.choices?.[0]?.message?.content
    return tryParseJson(content)
  } catch (err) {
    console.warn('[parse-dump] Groq error:', err?.message || err)
    return null
  } finally {
    t.clear()
  }
}

async function callGemini(userPrompt) {
  const key = process.env.GEMINI_API_KEY
  if (!key) return null
  const t = withTimeout(6000)
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
      signal: t.signal,
    })
    if (!res.ok) {
      console.warn(`[parse-dump] Gemini failed with status ${res.status}`)
      return null
    }
    const data = await res.json()
    const content = data?.candidates?.[0]?.content?.parts?.[0]?.text
    return tryParseJson(content)
  } catch (err) {
    console.warn('[parse-dump] Gemini error:', err?.message || err)
    return null
  } finally {
    t.clear()
  }
}

async function callOpenRouter(userPrompt) {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) return null
  const t = withTimeout(6000)
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        temperature: 0.1,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: t.signal,
    })
    if (!res.ok) {
      console.warn(`[parse-dump] OpenRouter failed with status ${res.status}`)
      return null
    }
    const data = await res.json()
    const content = data?.choices?.[0]?.message?.content
    return tryParseJson(content)
  } catch (err) {
    console.warn('[parse-dump] OpenRouter error:', err?.message || err)
    return null
  } finally {
    t.clear()
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text) {
    return res.status(400).json({ error: 'Missing text field' })
  }

  const todayIso = typeof body.todayIso === 'string' ? body.todayIso : new Date().toISOString()
  const userPrompt = `todayIso: ${todayIso}\nuser_text: ${text}`

  const providers = [
    { name: 'Groq', run: callGroq },
    { name: 'Gemini', run: callGemini },
    { name: 'OpenRouter', run: callOpenRouter },
  ]

  const configured = providers.filter(p =>
    (p.name === 'Groq' && process.env.GROQ_API_KEY) ||
    (p.name === 'Gemini' && process.env.GEMINI_API_KEY) ||
    (p.name === 'OpenRouter' && process.env.OPENROUTER_API_KEY),
  )

  for (const provider of providers) {
    const parsed = await provider.run(userPrompt)
    if (parsed) {
      return res.status(200).json({
        fallback: false,
        provider: provider.name,
        time_blocks: parsed.time_blocks || [],
        daily_log: parsed.daily_log || {},
        summary: parsed.summary || 'Sorted successfully.',
      })
    }
  }

  const reason = configured.length === 0
    ? 'No AI API keys configured (GROQ_API_KEY / GEMINI_API_KEY / OPENROUTER_API_KEY).'
    : `All configured providers failed or timed out: ${configured.map(p => p.name).join(', ')}.`

  return res.status(200).json({
    fallback: true,
    reason,
    time_blocks: [],
    daily_log: {},
    summary: 'All AI providers busy — falling back to local parser',
  })
}
