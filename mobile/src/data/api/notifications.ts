import { actorOf, AppError, read, write } from './core';
import type { ID, Notification } from '@/domain/types';

export async function listNotifications(filter: 'all' | 'action' = 'all'): Promise<Notification[]> {
  return read((d) => {
    const a = actorOf(d);
    return d.notifications
      .filter((n) => n.recipientProfileId === a.profileId && (filter === 'all' || n.needsAction))
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  });
}

export async function unreadCount(): Promise<number> {
  return read((d) => {
    const a = actorOf(d);
    return d.notifications.filter((n) => n.recipientProfileId === a.profileId && !n.readAt).length;
  });
}

export async function markRead(id: ID) {
  return write((d) => {
    const a = actorOf(d);
    const n = d.notifications.find((x) => x.id === id);
    if (!n || n.recipientProfileId !== a.profileId) throw new AppError('That notification is not yours.', 'forbidden');
    n.readAt = n.readAt ?? new Date().toISOString();
  });
}

export async function markAllRead() {
  return write((d) => {
    const a = actorOf(d);
    const now = new Date().toISOString();
    d.notifications.forEach((n) => { if (n.recipientProfileId === a.profileId && !n.readAt) n.readAt = now; });
  });
}
