import { InlineKeyboard } from 'grammy';
import type { InboxType } from '../../shared/types';
import type { BotStrings } from '../i18n/bot';

export function openPlannerKeyboard(t: BotStrings, appUrl: string): InlineKeyboard {
  return new InlineKeyboard().webApp(t.openPlanner, appUrl);
}

/** Row 1: type chips with ✓ on the current one. Row 2: delete + open. */
export function inboxItemKeyboard(
  t: BotStrings,
  itemId: string,
  currentType: InboxType,
  appUrl: string,
): InlineKeyboard {
  const chip = (name: string, type: InboxType) =>
    currentType === type ? `${name} ✓` : name;
  return new InlineKeyboard()
    .text(chip(`📝 ${t.typeNote}`, 'note'), `ib:note:${itemId}`)
    .text(chip(`💡 ${t.typeIdea}`, 'idea'), `ib:idea:${itemId}`)
    .text(chip(`✅ ${t.typeTask}`, 'task'), `ib:task:${itemId}`)
    .row()
    .text(t.delete, `ib:del:${itemId}`)
    .webApp(t.openPlanner, appUrl);
}
