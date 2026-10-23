import { Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { ReviewWidgetProps } from './review-timeline';

const ReviewWidget = (props: ReviewWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const color = dark ? '#F0F6EC' : '#172616';
  const accent = dark ? '#A7D78C' : '#386B27';
  return <VStack alignment="leading" spacing={6} modifiers={[widgetURL(props.url || 'studysnap:///review')]}>
    <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(accent)]}>StudySnap</Text>
    <Text modifiers={[font({ size: 36, weight: 'bold' }), foregroundStyle(color)]}>{props.count || '—'}</Text>
    <Text modifiers={[font({ size: 13 }), foregroundStyle(color)]}>{props.message || 'Mở StudySnap để cập nhật'}</Text>
    <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(accent)]}>{props.action || 'Mở ôn tập'}</Text>
    {environment.widgetFamily === 'systemMedium' && <Text modifiers={[font({ size: 11 }), foregroundStyle(color)]}>{props.updated || ''}</Text>}
  </VStack>;
};

export default createWidget('StudySnapReview', ReviewWidget);
