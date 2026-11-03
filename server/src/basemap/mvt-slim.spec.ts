import { describe, expect, it } from 'vitest';
import { slimTile } from './mvt-slim.ts';

const varint = (value: number): number[] => {
  const bytes: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    bytes.push((rest % 0x80) | 0x80);
    rest = Math.floor(rest / 0x80);
  }
  return [...bytes, rest];
};
const bytes = (tag: number, payload: Buffer | number[]): Buffer =>
  Buffer.concat([
    Buffer.from([...varint(tag * 8 + 2), ...varint(payload.length)]),
    Buffer.from(payload),
  ]);
const intField = (tag: number, value: number): Buffer =>
  Buffer.from([...varint(tag * 8), ...varint(value)]);
const zigzag = (value: number): number => (value << 1) ^ (value >> 31);

/** A closed right-triangle polygon with the given side length. */
function polygon(side: number, tags: number[]): Buffer {
  const geometry = [
    9,
    zigzag(0),
    zigzag(0),
    18,
    zigzag(side),
    zigzag(0),
    zigzag(0),
    zigzag(side),
    15,
  ];
  return bytes(
    2,
    Buffer.concat([
      bytes(2, tags.flatMap(varint)),
      intField(3, 3),
      bytes(4, geometry.flatMap(varint)),
    ]),
  );
}

function layer(name: string, features: Buffer[], values: string[]): Buffer {
  return bytes(
    3,
    Buffer.concat([
      bytes(1, Buffer.from(name)),
      ...features,
      bytes(3, Buffer.from('kind')),
      ...values.map((value) => bytes(4, bytes(1, Buffer.from(value)))),
      intField(5, 4096),
    ]),
  );
}

/** A point feature at the given tile units. */
const point = (x: number, y: number, tags: number[]): Buffer =>
  bytes(
    2,
    Buffer.concat([
      bytes(2, tags.flatMap(varint)),
      intField(3, 1),
      bytes(4, [9, zigzag(x), zigzag(y)].flatMap(varint)),
    ]),
  );

const placesLayer = (features: Buffer[]) =>
  bytes(
    3,
    Buffer.concat([
      bytes(1, Buffer.from('places')),
      ...features,
      bytes(3, Buffer.from('kind')),
      bytes(3, Buffer.from('kind_detail')),
      ...['locality', 'locality', 'village'].map((v) => bytes(4, bytes(1, Buffer.from(v)))),
    ]),
  );

const roads = layer('roads', [polygon(5, [0, 0])], ['residential']);
const landuse = (features: Buffer[]) => layer('landuse', features, ['park', 'residential']);

describe('slimTile', () => {
  it('keeps painted landuse kinds and drops unpainted ones', () => {
    const slim = slimTile(Buffer.concat([landuse([polygon(100, [0, 0]), polygon(100, [0, 1])])]));
    expect(slim).toEqual(landuse([polygon(100, [0, 0])]));
  });

  it('drops polygons too small to see', () => {
    const slim = slimTile(landuse([polygon(100, [0, 0]), polygon(5, [0, 0])]));
    expect(slim).toEqual(landuse([polygon(100, [0, 0])]));
  });

  it('drops decorative landuse kinds', () => {
    const tile = layer('landuse', [polygon(100, [0, 0]), polygon(100, [0, 1])], ['park', 'grass']);
    expect(slimTile(tile)).toEqual(layer('landuse', [polygon(100, [0, 0])], ['park', 'grass']));
  });

  it('drops path roads but keeps other roads', () => {
    const tile = layer('roads', [polygon(5, [0, 0]), polygon(5, [0, 1])], ['residential', 'path']);
    expect(slimTile(tile)).toEqual(layer('roads', [polygon(5, [0, 0])], ['residential', 'path']));
  });

  it('drops minor locality places but keeps villages', () => {
    const minor = polygon(5, [0, 0, 1, 1]);
    const village = polygon(5, [0, 0, 1, 2]);
    expect(slimTile(placesLayer([minor, village]))).toEqual(placesLayer([village]));
  });

  it('drops settlement labels that no served stop is near', () => {
    const near = point(1000, 2000, [0, 0, 1, 2]);
    const far = point(3000, 2000, [0, 0, 1, 2]);
    const slim = slimTile(placesLayer([near, far]), { isReachable: (x) => x < 0.5 });
    expect(slim).toEqual(placesLayer([near]));
  });

  it('keeps every place when no stops are known', () => {
    const tile = placesLayer([point(1000, 2000, [0, 0, 1, 2]), point(3000, 2000, [0, 0, 1, 2])]);
    expect(slimTile(tile)).toEqual(tile);
  });

  it('keeps only large polygons and overview landuse kinds at zoom 10', () => {
    const tile = layer(
      'landuse',
      [polygon(200, [0, 0]), polygon(50, [0, 0]), polygon(200, [0, 1])],
      ['park', 'school'],
    );
    expect(slimTile(tile, { zoom: 10 })).toEqual(
      layer('landuse', [polygon(200, [0, 0])], ['park', 'school']),
    );
    expect(slimTile(tile, { zoom: 13 })).toEqual(tile);
  });

  it('removes the pois layer entirely', () => {
    const tile = Buffer.concat([layer('pois', [polygon(100, [0, 0])], ['x']), roads]);
    expect(slimTile(tile)).toEqual(roads);
  });

  it('removes the buildings layer entirely', () => {
    const tile = Buffer.concat([layer('buildings', [polygon(100, [0, 0])], ['x']), roads]);
    expect(slimTile(tile)).toEqual(roads);
  });

  it('copies other layers byte for byte, even tiny ones', () => {
    const tile = Buffer.concat([roads, landuse([polygon(100, [0, 0])])]);
    expect(slimTile(tile)).toEqual(tile);
  });
});
