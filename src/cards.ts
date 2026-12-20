// The card types: how much space each needs, and how much it wants it in each situation.

import type { Card } from './solver.ts';

export interface Situation {
  id: string;
  label: string;
  priority: number;
  /** Stays on screen, at least as a chip. */
  keep?: boolean;
}

export interface CardType {
  type: string;
  name: string;
  /** Smallest width and height in dp for glance, compact, normal and expanded. */
  sizes: Card['sizes'];
  growth: number;
  max?: Card['max'];
  overlay?: boolean;
  /** What the card may have to say, the everyday one first. */
  situations: readonly [Situation, ...Situation[]];
}

export const CARD_TYPES: readonly CardType[] = [
  {
    type: 'clock', name: 'Clock', sizes: [[76, 32], [150, 64], [190, 130], [300, 210]], growth: 1,
    situations: [{ id: 'time', label: 'Time', priority: 48 }],
  },
  {
    type: 'climate', name: 'Climate', sizes: [[84, 32], [150, 72], [180, 150], [260, 250]], growth: 0.7,
    situations: [{ id: 'idle', label: 'Idle', priority: 36 }, { id: 'working', label: 'Heating', priority: 42 }],
  },
  {
    type: 'media', name: 'Media', sizes: [[120, 32], [200, 72], [200, 150], [300, 250]], growth: 1,
    situations: [
      { id: 'playing', label: 'Playing', priority: 70, keep: true },
      { id: 'paused', label: 'Paused', priority: 40, keep: true },
      { id: 'stopped', label: 'Stopped', priority: 12 },
    ],
  },
  {
    type: 'timers', name: 'Timers', sizes: [[92, 32], [150, 72], [180, 130], [240, 220]], growth: 0.5,
    situations: [
      { id: 'running', label: 'Running', priority: 62 },
      { id: 'ending', label: 'Last minute', priority: 74 },
      { id: 'ringing', label: 'Ringing', priority: 92 },
      { id: 'paused', label: 'Paused', priority: 34 },
    ],
  },
  {
    type: 'lights', name: 'Lights', sizes: [[84, 32], [190, 72], [220, 150], [320, 240]], growth: 0.8,
    situations: [{ id: 'day', label: 'Daytime', priority: 30 }, { id: 'night', label: 'On at night', priority: 34 }],
  },
  {
    type: 'alerts', name: 'Alerts', sizes: [[148, 32], [220, 72], [208, 120], [0, 0]], growth: 0.3, max: 'normal',
    situations: [{ id: 'warning', label: 'Warning', priority: 66 }, { id: 'critical', label: 'Critical', priority: 96 }],
  },
  {
    type: 'house', name: 'House', sizes: [[120, 32], [200, 72], [220, 150], [320, 230]], growth: 1,
    situations: [{ id: 'map', label: 'Map', priority: 22 }],
  },
  {
    type: 'air_quality', name: 'Air quality', sizes: [[84, 32], [170, 72], [170, 140], [300, 200]], growth: 0.4,
    situations: [
      { id: 'good', label: 'Good', priority: 18 },
      { id: 'poor', label: 'Poor', priority: 42, keep: true },
      { id: 'very_poor', label: 'Very poor', priority: 58, keep: true },
    ],
  },
  {
    type: 'calendar', name: 'Calendar', sizes: [[120, 32], [190, 72], [200, 140], [260, 220]], growth: 0.6,
    situations: [
      { id: 'today', label: 'Later today', priority: 28 },
      { id: 'soon', label: 'Within the hour', priority: 44 },
      { id: 'starting', label: 'Starting now', priority: 60, keep: true },
    ],
  },
  {
    type: 'covers', name: 'Covers', sizes: [[92, 32], [190, 72], [220, 150], [320, 240]], growth: 0.6,
    situations: [{ id: 'still', label: 'Still', priority: 16 }, { id: 'moving', label: 'Moving', priority: 38, keep: true }],
  },
  {
    type: 'door_lock', name: 'Doors and locks', sizes: [[100, 32], [190, 72], [220, 150], [320, 240]], growth: 0.5,
    situations: [{ id: 'secure', label: 'All closed', priority: 18 }, { id: 'open', label: 'Something open', priority: 42, keep: true }],
  },
  {
    type: 'energy', name: 'Energy', sizes: [[80, 32], [160, 72], [170, 130], [240, 200]], growth: 0.3,
    situations: [{ id: 'now', label: 'Now', priority: 14 }],
  },
  {
    type: 'camera', name: 'Camera', sizes: [[0, 0], [160, 100], [220, 150], [320, 220]], growth: 0.6,
    situations: [{ id: 'picture', label: 'Picture', priority: 15 }],
  },
  {
    type: 'cameras', name: 'Cameras', sizes: [[96, 32], [180, 110], [300, 180], [420, 260]], growth: 1,
    situations: [{ id: 'grid', label: 'Pictures', priority: 12 }],
  },
  {
    type: 'assist', name: 'Assist', sizes: [[0, 0], [200, 120], [240, 200], [300, 280]], growth: 1, overlay: true,
    situations: [{ id: 'listening', label: 'Listening', priority: 100 }],
  },
];

export const cardType = (type: string): CardType | undefined => CARD_TYPES.find((t) => t.type === type);
