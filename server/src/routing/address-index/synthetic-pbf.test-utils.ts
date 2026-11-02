import { osmBlockToPbfBlobBytes, type OsmPbfBlock } from '@osmix/pbf';

type Tags = Record<string, string>;
export type SyntheticNode = { id: number; lat: number; lon: number; tags?: Tags };
export type SyntheticWay = { id: number; refs: number[]; tags: Tags };

const toRaw = (degrees: number) => Math.round(degrees * 1e7);
const encoder = new TextEncoder();

function createStrings() {
  const strings = [''];
  const indexOf = (value: string) => {
    const known = strings.indexOf(value);
    if (known >= 0) {
      return known;
    }
    strings.push(value);
    return strings.length - 1;
  };
  return { indexOf, table: () => strings.map((value) => encoder.encode(value)) };
}

/** Delta-encodes like the PBF spec; the reader library hands these arrays back untouched. */
function deltas(values: number[]): number[] {
  return values.map((value, i) => value - (values[i - 1] ?? 0));
}

function denseBlock(nodes: SyntheticNode[]): OsmPbfBlock {
  const { indexOf, table } = createStrings();
  const keysVals = nodes.flatMap((node) => [
    ...Object.entries(node.tags ?? {}).flatMap(([key, value]) => [indexOf(key), indexOf(value)]),
    0,
  ]);
  const dense = {
    id: deltas(nodes.map((node) => node.id)),
    lat: deltas(nodes.map((node) => toRaw(node.lat))),
    lon: deltas(nodes.map((node) => toRaw(node.lon))),
    keys_vals: keysVals,
  };
  return {
    stringtable: table(),
    primitivegroup: [{ nodes: [], ways: [], relations: [], dense }],
  };
}

function plainNodeBlock(nodes: SyntheticNode[]): OsmPbfBlock {
  const { indexOf, table } = createStrings();
  const encoded = nodes.map((node) => ({
    id: node.id,
    lat: toRaw(node.lat),
    lon: toRaw(node.lon),
    keys: Object.keys(node.tags ?? {}).map((key) => indexOf(key)),
    vals: Object.values(node.tags ?? {}).map((value) => indexOf(value)),
  }));
  // The string table is read last: indexOf grows it while the nodes are encoded.
  return {
    stringtable: table(),
    primitivegroup: [{ ways: [], relations: [], nodes: encoded }],
  };
}

function wayBlock(ways: SyntheticWay[]): OsmPbfBlock {
  const { indexOf, table } = createStrings();
  const encoded = ways.map((way) => ({
    id: way.id,
    refs: deltas(way.refs),
    keys: Object.keys(way.tags).map((key) => indexOf(key)),
    vals: Object.values(way.tags).map((value) => indexOf(value)),
  }));
  return {
    stringtable: table(),
    primitivegroup: [{ nodes: [], relations: [], ways: encoded }],
  };
}

/** A header block, one dense and one plain node block, then one way block, like a real extract. */
export async function buildSyntheticPbf(parts: {
  denseNodes: SyntheticNode[];
  plainNodes: SyntheticNode[];
  ways: SyntheticWay[];
}): Promise<Uint8Array> {
  const chunks = await Promise.all([
    osmBlockToPbfBlobBytes({
      required_features: ['OsmSchema-V0.6', 'DenseNodes'],
      optional_features: [],
    }),
    osmBlockToPbfBlobBytes(denseBlock(parts.denseNodes)),
    osmBlockToPbfBlobBytes(plainNodeBlock(parts.plainNodes)),
    osmBlockToPbfBlobBytes(wayBlock(parts.ways)),
  ]);
  return Buffer.concat(chunks);
}
