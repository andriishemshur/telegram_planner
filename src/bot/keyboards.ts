import { InlineKeyboard } from 'grammy';
import type { InboxType } from '../../shared/types';

export function openPlannerKeyboard(appUrl: string): InlineKeyboard {
  return new InlineKeyboard().webApp('📋 Open Planner', appUrl);
}

/** Row 1: type chips with ✓ on the current one. Row 2: delete + open. */
export function inboxItemKeyboard(
  itemId: string,
  currentType: InboxType,
  appUrl: string,
): InlineKeyboard {
  const label = (emoji: string, name: string, type: InboxType) =>
    currentType === type ? `${emoji} ${name} ✓` : `${emoji} ${name}`;
  return new InlineKeyboard()
    .text(label('📝', 'Note', 'note'), `ib:note:${itemId}`)
    .text(label('💡', 'Idea', 'idea'), `ib:idea:${itemId}`)
    .text(label('✅', 'Task', 'task'), `ib:task:${itemId}`)
    .row()
    .text('🗑 Delete', `ib:del:${itemId}`)
    .webApp('📋 Open Planner', appUrl);
}
