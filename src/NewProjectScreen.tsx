import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import * as ipc from './ipc'
import { buildPrompt, defaults, GROUPS, type Group, OPTIONS, slug, TYPES, type Type, toggleOption } from './newProject'
import { showError } from './ProjectItem'
import type { Project } from './projects'

/** Escolhas do projeto novo à esquerda e o prompt pronto à direita. O app não cria nada no disco. */
export function NewProjectScreen({ projects, onBack }: { projects: Project[]; onBack: () => void }) {
  const [name, setName] = useState('')
  const [about, setAbout] = useState('')
  const [type, setType] = useState<Type>('web')
  const [selected, setSelected] = useState(() => defaults('web'))
  const [roots, setRoots] = useState<string[]>([])
  const [picked, setPicked] = useState<string | null>(null)
  /** o último prompt copiado; mudou alguma escolha, o botão volta a oferecer a cópia */
  const [copied, setCopied] = useState('')

  useEffect(() => {
    ipc.listRoots().then(setRoots, (e) => showError('Pastas', e))
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  const root = picked ?? roots[0]
  const folder = slug(name)
  const path = root && folder ? `${root.replace(/\\$/, '')}\\${folder}` : ''
  const taken = projects.some((p) => p.path.toLowerCase() === path.toLowerCase())
  const error =
    name.trim() && !folder ? 'Use pelo menos uma letra ou número.' : taken ? 'Já existe um projeto com esse nome.' : ''
  const prompt = path && !error ? buildPrompt({ name: name.trim(), path, type, about, selected }) : ''

  const changeType = (next: Type) => {
    setType(next)
    setSelected(defaults(next))
  }
  const copy = () =>
    navigator.clipboard.writeText(prompt).then(
      () => setCopied(prompt),
      (e) => showError('Não deu para copiar', e),
    )

  return (
    <div className="flex min-h-0 flex-1 border-t">
      <ScrollArea className="min-h-0 flex-1">
        <form className="max-w-2xl p-6" onSubmit={(e) => e.preventDefault()}>
          <FieldGroup>
            <Field data-invalid={!!error || undefined}>
              <FieldLabel htmlFor="new-name">Nome</FieldLabel>
              <Input
                id="new-name"
                autoFocus
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={!!error || undefined}
                aria-describedby="new-name-info"
                spellCheck={false}
              />
              {error ? (
                <FieldError id="new-name-info">{error}</FieldError>
              ) : (
                <FieldDescription id="new-name-info" className="wrap-anywhere">
                  {path || 'O nome da pasta sai daqui.'}
                </FieldDescription>
              )}
            </Field>
            {roots.length > 1 && root && (
              <FieldSet>
                <FieldLegend variant="label">Pasta</FieldLegend>
                <ToggleGroup
                  aria-label="Pasta"
                  spacing={1}
                  className="flex-wrap"
                  value={[root]}
                  onValueChange={([next]) => next && setPicked(next)}
                >
                  {roots.map((r) => (
                    <ToggleGroupItem key={r} value={r}>
                      {r}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </FieldSet>
            )}
            <Field>
              <FieldLabel htmlFor="new-about">O que ele faz (opcional)</FieldLabel>
              <Textarea
                id="new-about"
                rows={3}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Para quem é e o que a pessoa consegue fazer nele"
              />
            </Field>
            <FieldSet>
              <FieldLegend variant="label">Tipo</FieldLegend>
              <ToggleGroup
                aria-label="Tipo"
                spacing={1}
                value={[type]}
                onValueChange={([next]) => next && changeType(next as Type)}
              >
                {(Object.keys(TYPES) as Type[]).map((t) => (
                  <ToggleGroupItem key={t} value={t}>
                    {TYPES[t].label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>{TYPES[type].base}</FieldDescription>
            </FieldSet>
            {(Object.keys(GROUPS) as Group[]).map((group) => {
              const options = OPTIONS.filter((o) => o.group === group && o.types.includes(type))
              if (!options.length) return null
              return (
                <FieldSet key={group}>
                  <FieldLegend variant="label">{GROUPS[group]}</FieldLegend>
                  <ToggleGroup aria-label={GROUPS[group]} multiple spacing={1} className="flex-wrap" value={selected}>
                    {options.map((o) => (
                      <ToggleGroupItem
                        key={o.id}
                        value={o.id}
                        title={o.text}
                        onClick={() => setSelected((old) => toggleOption(old, o.id))}
                      >
                        {o.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </FieldSet>
              )
            })}
          </FieldGroup>
        </form>
      </ScrollArea>
      <section aria-label="Prompt" className="flex min-w-0 flex-1 flex-col border-l bg-card">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-4">
          <h2 className="font-semibold">Prompt</h2>
          <Button disabled={!prompt} onClick={copy}>
            {prompt && copied === prompt ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
            {prompt && copied === prompt ? 'Copiado' : 'Copiar'}
          </Button>
        </div>
        {prompt ? (
          <ScrollArea className="min-h-0 flex-1">
            <pre className="p-4 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap select-text">
              {prompt}
            </pre>
          </ScrollArea>
        ) : (
          <p className="p-4 text-muted-foreground">Dê um nome ao projeto para montar o prompt.</p>
        )}
      </section>
    </div>
  )
}
