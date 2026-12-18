// Pure palette data shared by the tour map, WebGL and the native canvas fallback.
// Keep the order aligned with TourStage.world. Forks and pickups retain their
// gameplay colours in every world.
export const worlds = [
  {
    name: '珊瑚海湾', color: '#4affea', ink: '#074365',
    sky: [0xc6fffa, 0x0182eb, 0xfff2d2, 0xc9f9ff],
    sea: [0x13d8c6, 0x0867c8], road: [0xffedcb, 0xf8e5c7],
    rail: 0xff5346, mark: 0xffffff, castle: [0x027ad7, 0x00c0d3],
  },
  {
    name: '薄荷雪原', color: '#bafff2', ink: '#15647b',
    sky: [0xe1fffb, 0x26add2, 0xf4ffff, 0x8bffe0],
    sea: [0x6bf2d5, 0x208aba], road: [0xc4faed, 0xb4f1e3],
    rail: 0x0b9dbc, mark: 0x3594a7, castle: [0x1885cc, 0x24daa9],
  },
  {
    name: '琥珀沙丘', color: '#ffda6b', ink: '#743319',
    sky: [0xffe5a2, 0xf47d4c, 0xffe7b6, 0xffbeb1],
    sea: [0xffc567, 0xdf733b], road: [0xffdaa6, 0xf6cd9b],
    rail: 0xc5522f, mark: 0xfffee2, castle: [0xd05826, 0xf28b34],
  },
  {
    name: '熔岩峡谷', color: '#ff994f', ink: '#5a1839',
    sky: [0xff9d67, 0x882450, 0xffdeb3, 0xff8c83],
    sea: [0xff7726, 0xa72739], road: [0x675272, 0x604969],
    rail: 0xff531c, mark: 0xffda85, castle: [0x9b1a47, 0xff5625],
  },
  {
    name: '樱花海岸', color: '#ffbcd9', ink: '#712851',
    sky: [0xffe8e3, 0xaf81da, 0xffe6de, 0xedadff],
    sea: [0xf7a4bd, 0x806bca], road: [0xffe0ea, 0xfdd6df],
    rail: 0xe63968, mark: 0xffffff, castle: [0xce2d64, 0xff7d94],
  },
  {
    name: '极夜冰川', color: '#74edff', ink: '#10296a',
    sky: [0x5693ca, 0x101348, 0xdaf6ff, 0x75eafa],
    sea: [0x1668b8, 0x162553], road: [0x477cae, 0x4173a6],
    rail: 0x1ccbe3, mark: 0xcbfbff, castle: [0x3549be, 0x00c8f4],
  },
  {
    name: '翡翠雨林', color: '#a1fa68', ink: '#105436',
    sky: [0xf2ffd0, 0x119797, 0xfff7c9, 0x9cfbc6],
    sea: [0x36be81, 0x0d6b65], road: [0xcfdfa9, 0xc4d79e],
    rail: 0x087756, mark: 0xf9ffd7, castle: [0x0b8061, 0x51bb52],
  },
  {
    name: '星云之巅', color: '#e7adff', ink: '#411c79',
    sky: [0x9953c9, 0x100c39, 0xf4dcff, 0x56deff],
    sea: [0x47227d, 0x150f3e], road: [0x4a4186, 0x443c7b],
    rail: 0xe552f6, mark: 0x68faff, castle: [0x772ed5, 0xdd3bd3],
  },
] as const;

export function tourWorld(index?: number) {
  return index === undefined ? undefined : worlds[index];
}

export function cssHex(rgb: number) {
  return '#' + rgb.toString(16).padStart(6, '0');
}
