import type { ReviewWidgetSnapshot } from './review-snapshot';

export interface ReviewWidgetProps {
  count: string;
  message: string;
  action: string;
  updated: string;
  url: string;
}
export function reviewWidgetTimeline(snapshot: ReviewWidgetSnapshot, language: 'vi' | 'en') {
  const en = language === 'en';
  const updated = `${en ? 'Updated' : 'Cập nhật'} ${new Date(snapshot.generatedAt).toLocaleString(en ? 'en-US' : 'vi-VN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  const entries = snapshot.entries.filter((entry) => entry.date < snapshot.validUntil).map((entry) => ({
    date: new Date(entry.date),
    props: {
      count: String(entry.dueCount),
      message: snapshot.totalCount === 0 ? (en ? 'Capture your first photo' : 'Chụp bài đầu tiên') : entry.dueCount === 0 ? (en ? 'No photos due yet' : 'Chưa có ảnh đến hạn') : (en ? 'photos due' : 'ảnh đến hạn'),
      action: snapshot.totalCount === 0 ? (en ? 'Open camera' : 'Mở Chụp') : (en ? 'Review now' : 'Mở ôn tập'),
      updated,
      url: snapshot.totalCount === 0 ? 'studysnap:///capture' : 'studysnap:///review'
    }
  }));
  entries.push({ date: new Date(snapshot.validUntil), props: {
    count: '—', message: en ? 'Open app to refresh' : 'Mở app để cập nhật',
    action: en ? 'Review now' : 'Mở ôn tập', updated, url: 'studysnap:///review'
  } });
  return entries;
}

/** Serialize reads as well as writes: a delayed old read must not restore a deleted count. */
export function createWidgetPublisher(publish: () => Promise<void>) {
  let tail = Promise.resolve();
  return () => {
    const result = tail.then(publish);
    tail = result.catch(() => undefined);
    return result;
  };
}
