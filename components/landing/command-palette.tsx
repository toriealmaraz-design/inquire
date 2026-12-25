'use client'

import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { ModalShell } from './modal-shell'

export type PaletteCommand = {
  id: string
  label: string
  hint: string
  keywords?: string
  run: () => void
}

type CommandPaletteProps = {
  commands: PaletteCommand[]
  onClose: () => void
}

export function CommandPalette({ commands, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter((command) =>
      `${command.label} ${command.hint} ${command.keywords ?? ''}`.toLowerCase().includes(q)
    )
  }, [commands, query])

  useEffect(() => {
    setSelected(0)
  }, [query])

  useEffect(() => {
    const current = filtered[selected]
    if (!current) return
    document.getElementById(`command-${current.id}`)?.scrollIntoView({ block: 'nearest' })
  }, [filtered, selected])

  const execute = (command: PaletteCommand) => {
    onClose()
    command.run()
  }

  const handleInputKeys = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelected((index) => (filtered.length ? (index + 1) % filtered.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelected((index) => (filtered.length ? (index - 1 + filtered.length) % filtered.length : 0))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setSelected(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setSelected(Math.max(0, filtered.length - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const command = filtered[selected]
      if (command) execute(command)
    }
  }

  const activeId = filtered[selected] ? `command-${filtered[selected].id}` : undefined
  const listId = filtered.length ? 'command-list' : undefined

  return (
    <ModalShell labelledBy="command-palette-title" onClose={onClose} position="top" panelClassName="max-w-lg">
      <h2 id="command-palette-title" className="sr-only">
        Command palette
      </h2>

      <div className="flex items-center gap-3 border-b border-landing-line px-4 py-3">
        <Search className="size-4 shrink-0 text-landing-subtle" aria-hidden="true" />
        <input
          data-autofocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleInputKeys}
          role="combobox"
          aria-expanded={filtered.length > 0}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          aria-label="Search commands"
          placeholder="Jump to brief, tracker, proof, or staff sign-in..."
          maxLength={80}
          className="min-h-10 w-full bg-transparent text-base text-landing-ink placeholder:text-landing-subtle"
        />
        <kbd className="hidden rounded border border-landing-line bg-landing-bg px-1.5 py-0.5 font-mono text-xs text-landing-muted sm:inline">
          ESC
        </kbd>
      </div>

      {filtered.length > 0 ? (
        <ul
          id="command-list"
          role="listbox"
          aria-label="Commands"
          className="modal-scroll max-h-80 space-y-1 overflow-y-auto p-2"
        >
          {filtered.map((command, index) => {
            const active = index === selected
            return (
              <li
                key={command.id}
                id={`command-${command.id}`}
                role="option"
                aria-selected={active}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => execute(command)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
                    active
                      ? 'border-landing-cyan/35 bg-landing-cyan/10'
                      : 'border-transparent hover:border-landing-cyan/20 hover:bg-landing-cyan/5'
                  }`}
                >
                  <span className="text-sm text-landing-ink">{command.label}</span>
                  <span className="text-right font-mono text-xs text-landing-subtle">{command.hint}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p role="status" className="px-4 py-8 text-center text-sm text-landing-muted">
          No matching command. Try “brief”, “track”, or “FAQ”.
        </p>
      )}

      <div className="hidden items-center gap-3 border-t border-landing-line px-4 py-2.5 font-mono text-xs text-landing-subtle sm:flex">
        <span>↑↓ navigate</span>
        <span>↵ open</span>
        <span>esc close</span>
      </div>
    </ModalShell>
  )
}
