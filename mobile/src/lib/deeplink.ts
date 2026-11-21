import { router, type Href } from 'expo-router';

/** Routes a notification may open. Anything else falls back to the notifications list. */
const OPENABLE = [/^\/order\/[\w-]+$/, /^\/brief\/[\w-]+$/, /^\/chat\/[\w-]+$/, /^\/circles$/, /^\/account\/messages$/];

export function canOpen(link?: string): link is string {
  return !!link && OPENABLE.some((r) => r.test(link));
}

export function openLink(link?: string) {
  if (canOpen(link)) router.push(link as Href);
  else router.push('/account/notifications');
}
