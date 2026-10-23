import { getSetting } from '../db/settings.repository';
import { readReviewWidgetSnapshot } from './review-snapshot.repository';
import { createWidgetPublisher, reviewWidgetTimeline } from './review-timeline';

export const refreshReviewWidget = createWidgetPublisher(async () => {
  const [snapshot, language, module] = await Promise.all([
    readReviewWidgetSnapshot(), getSetting('language'), import('./ReviewWidget.ios')
  ]);
  module.default.updateTimeline(reviewWidgetTimeline(snapshot, language === 'en' ? 'en' : 'vi'));
});
