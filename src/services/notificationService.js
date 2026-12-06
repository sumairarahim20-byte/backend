import { Notification } from '../models/Notification.js';

export async function createNotification({
  recipient,
  recipientRole,
  title,
  titleUr = '',
  message,
  messageUr = '',
  type,
  relatedBooking = null,
}) {
  return Notification.create({
    recipient,
    recipientRole,
    title,
    titleUr,
    message,
    messageUr,
    type,
    relatedBooking,
    isRead: false,
  });
}
