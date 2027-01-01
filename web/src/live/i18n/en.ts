export const en = {
  page: {
    title: 'Live traffic',
    aria: 'Live traffic map',
    updated: 'Updated {{time}}',
    loading: 'Loading live data',
    refreshFailed: 'Could not refresh. Showing the last data.',
    loadFailed: 'Could not load live traffic.',
    retry: 'Try again',
    empty: 'No live data right now.',
  },
  layers: {
    title: 'Show on map',
    roads: 'Roads',
    delays: 'Transit delays',
  },
  legend: {
    aria: 'Live traffic legend',
    roads:
      'Roads: traffic against its busy level (Gdynia) or speed against usual (Gdańsk, some Gdynia roads)',
    delays: 'Median transit delay',
    levels: {
      quiet: 'Quiet',
      moderate: 'Moderate',
      busy: 'Busy',
      veryBusy: 'Very busy',
    },
    delayBands: {
      quiet: 'Up to 1 min',
      moderate: 'Up to 3 min',
      busy: 'Up to 5 min',
      veryBusy: 'Over 5 min',
    },
    noBaseline: 'No baseline yet',
    outdated: 'Reading older than 30 min',
  },
  note: 'Road data covers Gdynia (traffic intensity, and speed on some roads) and some main roads in Gdańsk (speed). Delays cover Gdańsk and Gdynia. Low intensity can also mean a blocked road.',
  hottest: {
    title: 'Hottest places',
    delays: 'Longest delays',
    roads: 'Busiest roads in Gdynia',
    empty: 'Nothing to show yet.',
    roadLabel: '{{level}}, {{percent}}% of its busy level',
    delayLabel: '{{name}}: median delay {{minutes}} min',
  },
  tooltip: {
    level: 'Level: {{level}}',
    intensity: 'Intensity: {{value}}',
    usual: 'Busy level: {{value}}',
    speed: 'Speed: {{value}} km/h',
    usualSpeed: 'Usual speed: {{value}} km/h',
    noBaseline: 'No baseline yet',
    outdated: 'Outdated reading',
    age: 'Reading age: {{minutes}} min',
    stop: '{{name}}',
    median: 'Median delay: {{minutes}} min',
    trips: 'Vehicles: {{count}}',
  },
  credits: {
    lead: 'Live data:',
    tristar: 'ZDiZ Gdynia TRISTAR (roads)',
    delaysSuffix: '(delays)',
  },
};

export type LiveResource = typeof en;
