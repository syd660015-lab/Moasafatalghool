
import { BloomLevel, StudyUnit } from './types';

export const DEFAULT_BLOOM_LEVELS: BloomLevel[] = [
  { id: '1', name: 'تذكر', weight: 20 },
  { id: '2', name: 'فهم', weight: 25 },
  { id: '3', name: 'تطبيق', weight: 25 },
  { id: '4', name: 'تحليل', weight: 15 },
  { id: '5', name: 'تقويم', weight: 10 },
  { id: '6', name: 'ابتكار', weight: 5 },
];

export const DEFAULT_UNITS: StudyUnit[] = [
  { id: 'u1', name: 'الوحدة الأولى', hours: 4 },
  { id: 'u2', name: 'الوحدة الثانية', hours: 6 },
  { id: 'u3', name: 'الوحدة الثالثة', hours: 5 },
];
