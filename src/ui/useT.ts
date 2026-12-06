import { DICT } from '../i18n'
import { useAtlas } from '../state'

export function useT() {
  const lang = useAtlas((s) => s.lang)
  return DICT[lang]
}
