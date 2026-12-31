import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox'
import { Palette } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from '@/components/ui/combobox'
import { changeTheme, savedTheme, THEME_GROUPS, type ThemeOption } from './theme'

export function ThemePicker() {
  const [theme, setTheme] = useState(savedTheme)
  const change = (next: ThemeOption | null) => {
    if (!next) return
    setTheme(next)
    changeTheme(next)
  }
  return (
    <Combobox
      items={THEME_GROUPS}
      value={theme}
      onValueChange={change}
      itemToStringLabel={(t: ThemeOption) => t.name}
      autoHighlight
    >
      <ComboboxPrimitive.Trigger
        render={<Button variant="ghost" size="icon" aria-label={`Tema: ${theme.name}`} title={`Tema: ${theme.name}`} />}
      >
        <Palette />
      </ComboboxPrimitive.Trigger>
      <ComboboxContent align="end" className="w-72">
        <ComboboxInput showTrigger={false} placeholder="Buscar tema" aria-label="Buscar tema" />
        <ComboboxEmpty>Nenhum tema com esse nome.</ComboboxEmpty>
        <ComboboxList>
          {(group: (typeof THEME_GROUPS)[number]) => (
            <ComboboxGroup key={group.label} items={group.items}>
              <ComboboxLabel>{group.label}</ComboboxLabel>
              <ComboboxCollection>
                {(t: ThemeOption) => (
                  <ComboboxItem key={t.id} value={t}>
                    {t.name}
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
