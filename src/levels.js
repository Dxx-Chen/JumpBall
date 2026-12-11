import { MOUSE_STEER_SENSITIVITY } from './config.js';

export const LEVELS = [
  {
    name: '火星启程',
    en: 'MARS',
    planet: 0,
    trackMode: 'allLong',
    bounces: 1,
    sensitivity: MOUSE_STEER_SENSITIVITY
  },
  {
    name: '地球巡航',
    en: 'EARTH',
    planet: 1,
    trackMode: 'mixed',
    bounces: 10,
    sensitivity: MOUSE_STEER_SENSITIVITY * 1.4
  },
  {
    name: '金星迷航',
    en: 'VENUS',
    planet: 2,
    trackMode: 'mixed',
    bounces: 20,
    sensitivity: MOUSE_STEER_SENSITIVITY * 2.0
  },
  {
    name: '水星逃亡',
    en: 'MERCURY',
    planet: 3,
    trackMode: 'mixed',
    bounces: 200,
    sensitivity: MOUSE_STEER_SENSITIVITY * 3.2
  },
  {
    name: '无限模式',
    en: 'INFINITY',
    planet: 0,
    trackMode: 'mixed',
    bounces: Infinity,
    sensitivity: MOUSE_STEER_SENSITIVITY * 4.0,
    infinite: true
  }
];