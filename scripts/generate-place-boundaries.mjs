// Builds shared/src/placeBoundaries.json from OpenStreetMap (© OpenStreetMap contributors, ODbL).
// Run by hand when boundaries change: `pnpm run setup:place-boundaries`.
import { writeFile } from 'node:fs/promises';

const OVERPASS = 'https://overpass-api.de/api/interpreter';
const OUTPUT = new URL('../shared/src/placeBoundaries.json', import.meta.url);
const SCALE = 1e5; // stored coordinates are integers of 1e-5 degrees (about 1 m)
const TOLERANCE_METERS = 50;
// Coastline query box (south, west, north, east): wider than the voivodeship, so that the mainland
// shore stays in one piece and its ends fall outside every place.
const COAST_BOX = '53.45,16.3,55.1,20.4';
const COAST_FLOOR = 53; // south of every place
// Became a town while OpenStreetMap still tags the gmina as rural (TERC …2); GUS counts it urban-rural.
const STALE_URBAN_RURAL = new Set(['gmina Kobylnica']);
const METERS_PER_DEGREE = 111_320;
const METERS_PER_LON = METERS_PER_DEGREE * Math.cos((54.2 * Math.PI) / 180);

async function overpass(query) {
  const response = await fetch(OVERPASS, {
    method: 'POST',
    headers: { 'User-Agent': 'place-boundary-generator/1.0' },
    body: new URLSearchParams({ data: `[out:json][timeout:300];${query}` }),
  });

  if (!response.ok) {
    throw new Error(`Overpass answered ${String(response.status)}; try again later.`);
  }

  return (await response.json()).elements;
}

const bare = (name) => name.replace(/^gmina /, '');

/** The level-8 relation that is the town of an urban-rural gmina, not a same-named village. */
function townOf(gmina, level8) {
  const named = level8.filter((item) => item.tags.name === bare(gmina.tags.name));
  const marked = named.filter((item) => item.tags['name:prefix'] === 'miasto');
  const found = marked.length > 0 ? marked : named;

  if (found.length !== 1) {
    throw new Error(`${gmina.tags.name}: ${String(found.length)} town boundaries`);
  }

  return found[0];
}

/** TERC ends with the gmina kind: 1 urban, 2 rural, 3 urban-rural. */
function placesOf(gmina, level8) {
  const name = bare(gmina.tags.name);
  const kind = STALE_URBAN_RURAL.has(gmina.tags.name) ? '3' : gmina.tags['teryt:terc']?.at(6);

  if (kind === '1') {
    return [{ name, kind: 'town', relations: [gmina.id] }];
  }

  if (kind === '2') {
    return [{ name, kind: 'gmina', relations: [gmina.id] }];
  }

  if (kind !== '3') {
    throw new Error(`${name}: no usable teryt:terc`);
  }

  const town = townOf(gmina, level8);

  return [
    { name: town.tags.name, kind: 'town', relations: [town.id] },
    { name, kind: 'gmina', relations: [gmina.id, town.id] },
  ];
}

function deviation(point, start, end) {
  const east = (end.lon - start.lon) * METERS_PER_LON;
  const north = (end.lat - start.lat) * METERS_PER_DEGREE;
  const x = (point.lon - start.lon) * METERS_PER_LON;
  const y = (point.lat - start.lat) * METERS_PER_DEGREE;
  const length = east * east + north * north;
  const along = length > 0 ? Math.max(0, Math.min(1, (x * east + y * north) / length)) : 0;

  return Math.hypot(x - along * east, y - along * north);
}

function farthestFrom(points) {
  let found = { index: 0, distance: 0 };

  for (let index = 1; index < points.length - 1; index++) {
    const distance = deviation(points[index], points[0], points.at(-1));

    if (distance > found.distance) {
      found = { index, distance };
    }
  }

  return found;
}

/** Douglas-Peucker. A way's ends are kept, so junctions stay shared between neighbours. */
function simplify(points) {
  const { index, distance } = farthestFrom(points);

  if (distance <= TOLERANCE_METERS) {
    return [points[0], points.at(-1)];
  }

  const head = simplify(points.slice(0, index + 1));

  return [...head, ...simplify(points.slice(index)).slice(1)];
}

function encode(points) {
  let latitude = 0;
  let longitude = 0;

  return points.flatMap(({ lat, lon }) => {
    const delta = [Math.round(lat * SCALE) - latitude, Math.round(lon * SCALE) - longitude];
    latitude += delta[0];
    longitude += delta[1];

    return delta;
  });
}

/** Nodes where the ways do not join up, each with its position. */
function openEnds(wayIds, ways) {
  const open = new Map();

  for (const id of wayIds) {
    const { nodes, geometry } = ways.get(id);

    for (const end of [0, -1]) {
      if (!open.delete(nodes.at(end))) {
        open.set(nodes.at(end), geometry.at(end));
      }
    }
  }

  return [...open.values()];
}

/** Even-odd rule: listing a gmina's ways together with its town's ways leaves the gmina without it. */
function boundaryWays(relation) {
  const roles = ['outer', 'inner', ''];

  return relation.members
    .filter(({ type, role }) => type === 'way' && roles.includes(role))
    .map(({ ref }) => ref);
}

function waysOf(place, relations) {
  const wayIds = new Set();

  for (const way of place.relations.flatMap((id) => boundaryWays(relations.get(id)))) {
    if (!wayIds.delete(way)) {
      wayIds.add(way);
    }
  }

  return [...wayIds];
}

function boundingBox(arcs) {
  const points = arcs.flat();
  const latitudes = points.map(({ lat }) => lat);
  const longitudes = points.map(({ lon }) => lon);

  return [
    Math.min(...latitudes),
    Math.min(...longitudes),
    Math.max(...latitudes),
    Math.max(...longitudes),
  ].map((value) => Math.round(value * SCALE));
}

/**
 * Arcs that enclose the land under the even-odd rule: the coastline, and from each of its open ends a
 * meridian down to `COAST_FLOOR`. Only parallels are ever scanned, so no southern edge is needed.
 */
function landArcs(places, ways) {
  const coast = [...ways.values()].filter(({ tags }) => tags?.natural === 'coastline');
  const ends = openEnds(
    coast.map(({ id }) => id),
    ways,
  );
  const [, west, , east] = boundingBox(places.map(({ points }) => points));

  if (ends.some(({ lon }) => lon * SCALE > west && lon * SCALE < east)) {
    throw new Error('coastline is broken inside the voivodeship');
  }

  return [
    ...coast.map(({ id, geometry }) => ({ id, points: geometry })),
    ...ends.map((end) => ({ id: end, points: [end, { lat: COAST_FLOOR, lon: end.lon }] })),
  ];
}

/** A place with coastline in its box gets every land arc that reaches its latitudes. */
function withCoast(place, land, simplified) {
  const [south, west, north, east] = place.bbox.map((value) => value / SCALE);
  const coastal = land.some(({ points }) =>
    points.some(({ lat, lon }) => lat > south && lat < north && lon > west && lon < east),
  );

  if (!coastal) {
    return place;
  }

  const coast = land
    .map(({ index }) => index)
    .filter((index) => {
      const latitudes = simplified[index].map(({ lat }) => lat);

      return Math.min(...latitudes) <= north && Math.max(...latitudes) >= south;
    });

  return { ...place, coast };
}

function build(places, elements) {
  const relations = new Map(
    elements.filter(({ type }) => type === 'relation').map((item) => [item.id, item]),
  );
  const ways = new Map(
    elements.filter(({ type }) => type === 'way').map((item) => [item.id, item]),
  );
  const arcIndex = new Map();
  const arcs = [];
  const simplified = [];
  const addArc = (id, points) => {
    if (!arcIndex.has(id)) {
      arcIndex.set(id, arcs.length);
      simplified.push(simplify(points));
      arcs.push(encode(simplified.at(-1)));
    }

    return arcIndex.get(id);
  };
  const outlined = places.map((place) => {
    const wayIds = waysOf(place, relations);

    if (openEnds(wayIds, ways).length > 0) {
      throw new Error(`${place.name}: boundary is not closed`);
    }

    const indices = wayIds.map((id) => addArc(id, ways.get(id).geometry));
    const points = indices.flatMap((index) => simplified[index]);
    const bbox = boundingBox([points]);

    return { name: place.name, kind: place.kind, bbox, arcs: indices, points };
  });
  const land = landArcs(outlined, ways).map(({ id, points }) => ({
    points,
    index: addArc(id, points),
  }));
  const output = outlined.map(({ points: _points, ...place }) =>
    withCoast(place, land, simplified),
  );

  return { places: output, arcs };
}

const lines = (items) => items.map((item) => JSON.stringify(item)).join(',\n');

async function main() {
  const tagged = await overpass(
    'area["admin_level"="4"]["ISO3166-2"="PL-22"]->.region;' +
      'rel(area.region)["boundary"="administrative"]["admin_level"~"^(7|8)$"];out tags;',
  );
  const gminas = tagged.filter(
    ({ tags }) => tags.admin_level === '7' && tags['teryt:terc']?.startsWith('22'),
  );
  const level8 = tagged.filter(({ tags }) => tags.admin_level === '8');
  const places = gminas
    .flatMap((gmina) => placesOf(gmina, level8))
    .toSorted((first, second) => first.name.localeCompare(second.name, 'pl'));
  const ids = [...new Set(places.flatMap(({ relations }) => relations))];
  const elements = await overpass(
    `rel(id:${ids.join(',')});out body;way(r);out body geom;` +
      `way["natural"="coastline"](${COAST_BOX});out body geom;`,
  );
  const data = build(places, elements);
  await writeFile(
    OUTPUT,
    `{"attribution":"© OpenStreetMap contributors, ODbL 1.0",\n"places":[\n${lines(data.places)}\n],\n"arcs":[\n${lines(data.arcs)}\n]}\n`,
  );
  const towns = data.places.filter(({ kind }) => kind === 'town').length;
  console.log(
    `${String(gminas.length)} gminas, ${String(towns)} towns, ${String(data.arcs.length)} arcs`,
  );
}

await main();
