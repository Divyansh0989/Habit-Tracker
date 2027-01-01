import React, { useEffect, useRef, useState } from 'react'
import { FocusFlowchart } from './FocusFlowchart'
import { WeeklySchedule } from './WeeklySchedule'
import { useBurdenModules } from '../hooks/useBurdenModules'
import { formatParsedBlockSummary, parseWithFallback } from '../lib/naturalCommandParser'

type SpeechRec = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeechConstructor(): (new () => SpeechRec) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/**
 * Tab 3: Focus & Schedule — real natural-language parser + Voice Dump modal
 * wired straight into useBurdenModules() mutations.
 */
export function FocusAndScheduleDeck() {
  const modules = useBurdenModules()
  const { createTimeBlock, updateTodayLog, todayLog } = modules
  const [quickInput, setQuickInput] = useState('')
  const [parsing, setParsing] = useState(false)
  const [toast, setToast] = useState('')
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [listening, setListening] = useState(false)
  const [voiceHint, setVoiceHint] = useState('')
  const recRef = useRef<SpeechRec | null>(null)

  const applyCommandText = async (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed || parsing) return
    setParsing(true)
    setToast('Sorting…')
    try {
      const parsed = await parseWithFallback(trimmed)
      const summaries: string[] = []

      for (const block of parsed.blocks) {
        createTimeBlock(block)
        summaries.push(formatParsedBlockSummary(block))
      }
      if (parsed.sleepHours !== undefined) {
        updateTodayLog({ sleep_hours: parsed.sleepHours })
        summaries.push(`sleep ${parsed.sleepHours}h`)
      }
      if (parsed.waterDelta !== undefined) {
        updateTodayLog({ water_count: Math.min(8, todayLog.water_count + parsed.waterDelta) })
        summaries.push(`water +${parsed.waterDelta}`)
      }
      if (parsed.damageReport) {
        updateTodayLog({ damage_report: parsed.damageReport })
        summaries.push('journal updated')
      }
      summaries.push(...parsed.notes)

      if (summaries.length === 0) {
        setToast(parsed.summary || 'Include a time (e.g. "gym 6pm"), sleep ("slept 7.5h"), or water ("water 2").')
      } else {
        setToast(`Sorted via ${parsed.provider} · ${summaries.join(' · ')}`)
      }
    } finally {
      setParsing(false)
    }
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    void applyCommandText(quickInput)
    setQuickInput('')
  }

  const stopListening = () => {
    try {
      recRef.current?.stop()
    } catch {
      // ignore
    }
    recRef.current = null
    setListening(false)
  }

  const startListening = () => {
    const Ctor = getSpeechConstructor()
    if (!Ctor) {
      setVoiceHint('Speech recognition is unavailable in this browser — type or paste below.')
      return
    }
    setVoiceHint('')
    try {
      const rec = new Ctor()
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-US'
      rec.onresult = event => {
        let text = ''
        for (let i = 0; i < event.results.length; i++) {
          text += event.results[i][0].transcript + ' '
        }
        setTranscript(text.trim())
      }
      rec.onerror = err => {
        setVoiceHint(err?.error === 'not-allowed' ? 'Microphone blocked — type or paste below.' : `Mic error: ${err?.error ?? 'unknown'}.`)
        setListening(false)
      }
      rec.onend = () => setListening(false)
      recRef.current = rec
      rec.start()
      setListening(true)
    } catch {
      setVoiceHint('Could not start microphone — type or paste below.')
      setListening(false)
    }
  }

  useEffect(() => () => stopListening(), [])

  return (
    <div className="burden-deck focus-schedule-deck option-c-deck">
      <form className="floating-command-pill" onSubmit={handleSubmit} aria-label="Quick natural language capture">
        <span className="command-pill-dot" aria-hidden="true" />
        <input
          type="text"
          value={quickInput}
          onChange={e => setQuickInput(e.target.value)}
          placeholder="Gym 6pm, Study 9am..."
          aria-label="Type your day in one sentence"
        />
        <button
          type="button"
          className="burden-btn-ghost"
          onClick={() => {
            setVoiceOpen(true)
            setVoiceHint('')
          }}
        >
          Mic
        </button>
        <button type="submit" className="command-pill-btn" disabled={parsing}>
          {parsing ? 'Sorting…' : 'Enter'}
        </button>
      </form>
      {toast && (
        <p className="command-pill-feedback" role="status">
          {toast}
        </p>
      )}
      <div className="focus-schedule-grid">
        <div className="focus-schedule-col focus-schedule-left">
          <FocusFlowchart />
        </div>
        <div className="focus-schedule-col focus-schedule-right">
          <WeeklySchedule modules={modules} />
        </div>
      </div>

      {voiceOpen && (
        <div
          className="voice-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Voice Dump"
          onClick={() => {
            stopListening()
            setVoiceOpen(false)
          }}
        >
          <div className="voice-modal-card" onClick={e => e.stopPropagation()}>
            <h3 style={{ font: "600 18px/1.2 'Space Grotesk', sans-serif", color: '#E8EDF3', margin: '0 0 8px' }}>
              Voice Dump
            </h3>
            <p style={{ font: "400 12px/1.4 'Inter', sans-serif", color: '#91A0B2', margin: '0 0 14px' }}>
              Speak or paste your day (e.g. &ldquo;Gym 6pm, deep work 9am-11am, slept 7.5 hours, drank 2 glasses&rdquo;).
            </p>
            <textarea
              rows={4}
              value={transcript}
              onChange={e => setTranscript(e.target.value)}
              placeholder="Live transcript appears here..."
              style={{
                width: '100%',
                borderRadius: 14,
                padding: 12,
                background: 'rgba(8,11,19,0.72)',
                border: '1px solid rgba(255,255,255,0.12)',
                color: '#E8EDF3',
                font: "400 13px/1.5 'Inter', sans-serif",
              }}
            />
            {voiceHint && (
              <p style={{ font: "400 11px/1.4 'JetBrains Mono', monospace", color: '#FF6B73', margin: '8px 0 0' }}>
                {voiceHint}
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              {listening && (
                <span className="voice-waveform" aria-label="Listening" style={{ marginRight: 'auto' }}>
                  <i /><i /><i /><i /><i />
                </span>
              )}
              <button
                type="button"
                className="burden-btn-ghost"
                onClick={() => (listening ? stopListening() : startListening())}
              >
                {listening ? 'Stop Mic' : 'Start Mic'}
              </button>
              <button
                type="button"
                className="burden-btn-ghost"
                onClick={() => {
                  stopListening()
                  setVoiceOpen(false)
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="burden-btn-primary"
                onClick={() => {
                  stopListening()
                  applyCommandText(transcript)
                  setTranscript('')
                  setVoiceOpen(false)
                }}
              >
                Done, sort it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FocusAndScheduleDeck
