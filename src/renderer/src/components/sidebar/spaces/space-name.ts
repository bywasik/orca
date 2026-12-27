import type { Translate } from '@/i18n/use-translate'
import type { Space } from './space-layout'

/** The default Space has no saved name until the user gives it one. */
export const spaceName = (space: Space, t: Translate): string =>
  space.name || t('sidebar.spaces.defaultName', 'Main')
