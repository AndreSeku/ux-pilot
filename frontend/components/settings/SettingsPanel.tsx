'use client'

import { useState, useEffect, useCallback } from 'react'
import { fetchConfig, updateConfig, fetchOllamaModels } from '@/lib/api'
import { X, Save, Eye, EyeOff, RefreshCw, AlertCircle, CheckCircle } from 'lucide-react'

interface SettingsPanelProps {
  onClose: () => void
}

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI', needsKey: true, models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'] },
  { value: 'anthropic', label: 'Anthropic (Claude)', needsKey: true, models: ['claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022', 'claude-3-opus-20240229'] },
  { value: 'github_copilot', label: 'GitHub Copilot', needsKey: true, models: ['gpt-4o', 'gpt-4o-mini', 'o1', 'o1-mini'] },
  { value: 'ollama', label: 'Ollama (Local)', needsKey: false, models: [] },
  { value: 'azure', label: 'Azure OpenAI', needsKey: true, models: [] },
]

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const [config, setConfig] = useState({
    provider: 'openai',
    model: 'gpt-4o',
    api_key: '',
    api_base: '',
    temperature: 0.7,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showKey, setShowKey] = useState(false)

  // Ollama-specific state
  const [ollamaModels, setOllamaModels] = useState<string[]>([])
  const [ollamaLoading, setOllamaLoading] = useState(false)
  const [ollamaError, setOllamaError] = useState<string | null>(null)

  useEffect(() => {
    fetchConfig().then((data) => {
      setConfig({
        provider: (data.provider as string) || 'openai',
        model: (data.model as string) || 'gpt-4o',
        api_key: '',
        api_base: (data.api_base as string) || '',
        temperature: (data.temperature as number) || 0.7,
      })
      setLoading(false)
    })
  }, [])

  const loadOllamaModels = useCallback(async (apiBase?: string) => {
    setOllamaLoading(true)
    setOllamaError(null)
    const result = await fetchOllamaModels(apiBase)
    setOllamaLoading(false)
    if (result.error || result.models.length === 0) {
      setOllamaError(result.error || 'No models found. Is Ollama running?')
      setOllamaModels([])
    } else {
      setOllamaModels(result.models)
      setOllamaError(null)
      // Auto-select first model if current model not in list
      setConfig(prev => ({
        ...prev,
        model: result.models.includes(prev.model) ? prev.model : result.models[0],
      }))
    }
  }, [])

  // Load Ollama models when provider switches to ollama
  useEffect(() => {
    if (config.provider === 'ollama' && !loading) {
      loadOllamaModels(config.api_base || undefined)
    }
  }, [config.provider, loading]) // intentionally not including api_base to avoid loop

  const selectedProvider = PROVIDERS.find(p => p.value === config.provider)
  const isOllama = config.provider === 'ollama'

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateConfig(config)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      console.error(e)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
        <div className="bg-[var(--bg-surface)] rounded-2xl p-8">
          <p className="text-[var(--text-muted)]">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] w-full max-w-lg shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Settings</h2>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <h3 className="text-xs font-semibold text-[var(--accent-purple)] uppercase tracking-wider">
            LLM Configuration
          </h3>

          {/* Provider */}
          <div>
            <label className="text-xs text-[var(--text-muted)] mb-1.5 block">Provider</label>
            <select
              value={config.provider}
              onChange={(e) => {
                const prov = PROVIDERS.find(p => p.value === e.target.value)
                setConfig(prev => ({
                  ...prev,
                  provider: e.target.value,
                  model: prov?.models[0] || prev.model,
                  api_base: e.target.value === 'ollama' ? (prev.api_base || 'http://localhost:11434') : prev.api_base,
                }))
              }}
              className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)]"
            >
              {PROVIDERS.map(p => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </div>

          {/* Ollama: API Base + Model Picker */}
          {isOllama && (
            <>
              <div>
                <label className="text-xs text-[var(--text-muted)] mb-1.5 block">
                  Ollama URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={config.api_base}
                    onChange={(e) => setConfig(prev => ({ ...prev, api_base: e.target.value }))}
                    placeholder="http://localhost:11434"
                    className="flex-1 bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)] placeholder:text-[var(--text-muted)]"
                  />
                  <button
                    onClick={() => loadOllamaModels(config.api_base || undefined)}
                    disabled={ollamaLoading}
                    title="Refresh model list"
                    className="px-3 py-2 bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg text-[var(--text-muted)] hover:text-[var(--accent-blue)] hover:border-[var(--accent-blue)] transition-colors disabled:opacity-40"
                  >
                    <RefreshCw size={14} className={ollamaLoading ? 'animate-spin' : ''} />
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-[var(--text-muted)] mb-1.5 block">
                  Model
                </label>

                {ollamaError ? (
                  <div className="rounded-lg border border-[rgba(243,139,168,0.4)] bg-[rgba(243,139,168,0.1)] px-3 py-2.5 flex items-start gap-2">
                    <AlertCircle size={14} className="text-[var(--accent-red)] mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-[var(--accent-red)]">{ollamaError}</p>
                      <p className="text-[10px] text-[var(--text-muted)] mt-1">
                        Make sure Ollama is running: <code className="text-[var(--accent-teal)]">ollama serve</code>
                      </p>
                    </div>
                  </div>
                ) : ollamaLoading ? (
                  <div className="bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2.5 text-sm text-[var(--text-muted)] flex items-center gap-2">
                    <RefreshCw size={13} className="animate-spin" />
                    Loading installed models...
                  </div>
                ) : ollamaModels.length > 0 ? (
                  <>
                    <select
                      value={config.model}
                      onChange={(e) => setConfig(prev => ({ ...prev, model: e.target.value }))}
                      className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)]"
                    >
                      {ollamaModels.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <p className="text-[10px] text-[var(--accent-green)] mt-1 flex items-center gap-1">
                      <CheckCircle size={10} />
                      {ollamaModels.length} model{ollamaModels.length !== 1 ? 's' : ''} found
                    </p>
                  </>
                ) : (
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => setConfig(prev => ({ ...prev, model: e.target.value }))}
                    placeholder="e.g. llama3.1:8b"
                    className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)] placeholder:text-[var(--text-muted)]"
                  />
                )}
              </div>
            </>
          )}

          {/* Non-Ollama: Model Picker */}
          {!isOllama && (
            <div>
              <label className="text-xs text-[var(--text-muted)] mb-1.5 block">Model</label>
              {selectedProvider && selectedProvider.models.length > 0 ? (
                <select
                  value={config.model}
                  onChange={(e) => setConfig(prev => ({ ...prev, model: e.target.value }))}
                  className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)]"
                >
                  {selectedProvider.models.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={config.model}
                  onChange={(e) => setConfig(prev => ({ ...prev, model: e.target.value }))}
                  placeholder="e.g. gpt-4o"
                  className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)] placeholder:text-[var(--text-muted)]"
                />
              )}
            </div>
          )}

          {/* API Key (not for Ollama) */}
          {!isOllama && (
            <div>
              <label className="text-xs text-[var(--text-muted)] mb-1.5 block">
                API Key <span className="text-[var(--accent-red)]">*</span>
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={config.api_key}
                  onChange={(e) => setConfig(prev => ({ ...prev, api_key: e.target.value }))}
                  placeholder="sk-... (leave empty to keep existing)"
                  className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 pr-9 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </div>
          )}

          {/* API Base for Azure */}
          {config.provider === 'azure' && (
            <div>
              <label className="text-xs text-[var(--text-muted)] mb-1.5 block">API Base URL</label>
              <input
                type="text"
                value={config.api_base}
                onChange={(e) => setConfig(prev => ({ ...prev, api_base: e.target.value }))}
                placeholder="https://...azure.com/..."
                className="w-full bg-[var(--bg-overlay)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-purple)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          )}

          {/* Temperature */}
          <div>
            <label className="text-xs text-[var(--text-muted)] mb-1.5 flex justify-between">
              <span>Temperature</span>
              <span className="text-[var(--accent-blue)]">{config.temperature}</span>
            </label>
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={config.temperature}
              onChange={(e) => setConfig(prev => ({ ...prev, temperature: parseFloat(e.target.value) }))}
              className="w-full accent-[#cba6f7]"
            />
            <div className="flex justify-between text-[10px] text-[var(--text-muted)] mt-0.5">
              <span>Precise</span>
              <span>Creative</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--border)] flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-[var(--accent-purple)] text-[var(--bg-base)] rounded-lg text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            <Save size={13} />
            {saved ? 'Saved!' : saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  )
}
