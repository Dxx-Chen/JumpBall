import { ASSET_BASE } from './config.js';

export const PALETTE_KEYS = ['fog', 'grid', 'key', 'rim', 'ripple'];

export const SCENES = [
  {
    key: 'mars',
    name: 'Mars',
    number: '[03]',
    media: { type: 'video', src: ASSET_BASE + 'mars.mp4' },
    palette: { fog: 0x1a0d09, grid: 0x5a3322, key: 0xffb27a, rim: 0xff6b3d, ripple: 0xff8c5a },
    facts: [
      ['Distance', 'About 228 million km (1.5 astronomical units).'],
      ['Year', 'One Martian year is equal to 687 Earth days.'],
      ['Temperature', 'Around -60 °C, dropping to -125 °C at the poles in winter.'],
      ['Atmosphere', 'Very thin, consisting of 95% carbon dioxide, with frequent dust storms.']
    ]
  },
  {
    key: 'earth',
    name: 'Earth',
    number: '[02]',
    media: { type: 'video', src: ASSET_BASE + 'earth.mp4' },
    palette: { fog: 0x0a1220, grid: 0x24405a, key: 0xfff4e2, rim: 0x4cc9f0, ripple: 0x6ee7ff },
    facts: [
      ['Distance', '149.6 million km from the Sun.'],
      ['Year', '365.25 Earth days.'],
      ['Temperature', 'Average surface temperature around 15 °C.'],
      ['Atmosphere', 'Mostly nitrogen and oxygen, supporting life and liquid water.']
    ]
  },
  {
    key: 'venus',
    name: 'Venus',
    number: '[06]',
    media: { type: 'video', src: ASSET_BASE + 'venus.mp4' },
    palette: { fog: 0x1a1408, grid: 0x5a4a20, key: 0xffe6a8, rim: 0xffc14d, ripple: 0xffd166 },
    facts: [
      ['Distance', '108.2 million km from the Sun.'],
      ['Year', '225 Earth days.'],
      ['Temperature', 'Around 465 °C — the hottest planet in the Solar System.'],
      ['Atmosphere', 'Extremely dense, mostly carbon dioxide, with clouds of sulfuric acid.']
    ]
  },
  {
    key: 'mercury',
    name: 'Mercury',
    number: '[04]',
    media: { type: 'image', src: ASSET_BASE + 'mercury.jpg' },
    palette: { fog: 0x101014, grid: 0x3a3a44, key: 0xf2f0ec, rim: 0x9aa4b8, ripple: 0xcfd6e4 },
    facts: [
      ['Distance', '57.9 million km from the Sun.'],
      ['Year', 'One Mercury year lasts only 88 Earth days.'],
      ['Temperature', 'Roughly -173 °C at night and 427 °C in daylight.'],
      ['Atmosphere', 'Almost none — a thin exosphere of oxygen and sodium.']
    ]
  }
];
