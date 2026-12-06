import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { isValidObjectId } from '../utils/sanitize.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { updatedAfter, lastUpdated, unreadOnly } = req.query;
  const query = { recipient: req.user._id };

  if (unreadOnly === 'true') {
    query.isRead = false;
  }

  const since = updatedAfter || lastUpdated;
  if (since) {
    const parsed = new Date(String(since));
    if (!Number.isNaN(parsed.getTime())) {
      query.updatedAt = { $gt: parsed };
    }
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(query)
      .populate('relatedBooking', 'trackingNumber bookingStatus')
      .sort({ createdAt: -1 })
      .limit(50),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  res.json({
    success: true,
    notifications,
    unreadCount,
    serverTimestamp: new Date().toISOString(),
  });
});

export const getUnreadCount = asyncHandler(async (req, res) => {
  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });

  res.json({
    success: true,
    unreadCount,
    serverTimestamp: new Date().toISOString(),
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new AppError('Invalid notification ID.', 400, 'INVALID_ID');
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipient: req.user._id },
    { $set: { isRead: true } },
    { new: true }
  );

  if (!notification) {
    throw new AppError('Notification not found or access denied.', 404, 'NOTIFICATION_NOT_FOUND');
  }

  res.json({ success: true, notification });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );

  res.json({
    success: true,
    modifiedCount: result.modifiedCount,
  });
});
