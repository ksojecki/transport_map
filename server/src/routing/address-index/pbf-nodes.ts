import type { OsmPbfBlock, OsmPbfDenseNodes } from '@osmix/pbf';

export type Tags = Record<string, string>;
export type NodeVisit = (id: number, latitude: number, longitude: number, tags: () => Tags) => void;

const WANTED = new Set([
  'addr:street',
  'addr:place',
  'addr:housenumber',
  'addr:city',
  'name',
  'place',
  'highway',
]);
const decoder = new TextDecoder();
const NO_TAGS = { keys: [] as number[], vals: [] as number[] };

export function decodeStrings(block: OsmPbfBlock): string[] {
  return block.stringtable.map((bytes) => decoder.decode(bytes));
}

/** Keeps only the tags the index needs; `keys` and `vals` index the block's string table. */
export function tagsOf(strings: string[], keys: ArrayLike<number>, vals: ArrayLike<number>): Tags {
  const tags: Tags = {};
  for (let i = 0; i < keys.length; i += 1) {
    const key = strings[keys[i]!]!;
    if (WANTED.has(key)) {
      tags[key] = strings[vals[i]!]!;
    }
  }
  return tags;
}

type Frame = { scale: number; latOffset: number; lonOffset: number };

const frameOf = (block: OsmPbfBlock): Frame => ({
  scale: block.granularity ?? 1e7,
  latOffset: block.lat_offset ?? 0,
  lonOffset: block.lon_offset ?? 0,
});

/** DenseNodes keep every node's tags in one 0-terminated run of key/value index pairs. */
function denseTagLists(keysVals: number[]): Array<{ keys: number[]; vals: number[] }> {
  const lists: Array<{ keys: number[]; vals: number[] }> = [];
  let at = 0;
  while (at < keysVals.length) {
    const list = { keys: [] as number[], vals: [] as number[] };
    while (at < keysVals.length && keysVals[at] !== 0) {
      list.keys.push(keysVals[at]!);
      list.vals.push(keysVals[at + 1]!);
      at += 2;
    }
    lists.push(list);
    at += 1;
  }
  return lists;
}

/** Ids and coordinates of dense nodes are delta encoded; the reader hands them back untouched. */
function visitDense(dense: OsmPbfDenseNodes, strings: string[], frame: Frame, visit: NodeVisit) {
  const lists = denseTagLists(dense.keys_vals);
  let id = 0;
  let lat = 0;
  let lon = 0;
  dense.id.forEach((delta, i) => {
    id += delta;
    lat += dense.lat[i]!;
    lon += dense.lon[i]!;
    const { keys, vals } = lists[i] ?? NO_TAGS;
    visit(id, frame.latOffset + lat / frame.scale, frame.lonOffset + lon / frame.scale, () =>
      tagsOf(strings, keys, vals),
    );
  });
}

/** Visits plain and dense nodes with decoded coordinates and lazily decoded tags. */
export function visitNodes(block: OsmPbfBlock, visit: NodeVisit) {
  const strings = decodeStrings(block);
  const frame = frameOf(block);
  for (const group of block.primitivegroup) {
    for (const node of group.nodes) {
      visit(
        node.id,
        frame.latOffset + node.lat / frame.scale,
        frame.lonOffset + node.lon / frame.scale,
        () => tagsOf(strings, node.keys, node.vals),
      );
    }
    if (group.dense) {
      visitDense(group.dense, strings, frame, visit);
    }
  }
}
