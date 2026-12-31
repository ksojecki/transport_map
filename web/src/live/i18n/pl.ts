import type { LiveResource } from './en';

export const pl: LiveResource = {
  page: {
    title: 'Ruch na żywo',
    aria: 'Mapa ruchu na żywo',
    updated: 'Aktualizacja {{time}}',
    loading: 'Wczytywanie danych na żywo',
    refreshFailed: 'Nie udało się odświeżyć. Pokazuję ostatnie dane.',
    loadFailed: 'Nie udało się wczytać ruchu na żywo.',
    retry: 'Spróbuj ponownie',
    empty: 'Brak danych na żywo w tej chwili.',
  },
  layers: {
    title: 'Pokaż na mapie',
    roads: 'Drogi',
    delays: 'Opóźnienia',
  },
  legend: {
    aria: 'Legenda ruchu na żywo',
    roads: 'Natężenie ruchu względem poziomu szczytu',
    delays: 'Mediana opóźnienia pojazdów',
    levels: {
      quiet: 'Spokojny ruch',
      moderate: 'Umiarkowany ruch',
      busy: 'Duży ruch',
      veryBusy: 'Bardzo duży ruch',
    },
    delayBands: {
      quiet: 'Do 1 min',
      moderate: 'Do 3 min',
      busy: 'Do 5 min',
      veryBusy: 'Powyżej 5 min',
    },
    noBaseline: 'Brak punktu odniesienia',
    outdated: 'Odczyt starszy niż 30 min',
  },
  note: 'Dane o drogach obejmują tylko Gdynię. Opóźnienia obejmują Gdańsk i Gdynię. Niskie natężenie może oznaczać także zablokowaną drogę.',
  hottest: {
    title: 'Najgorętsze miejsca',
    delays: 'Największe opóźnienia',
    roads: 'Najbardziej zatłoczone drogi',
    empty: 'Nic do pokazania.',
    roadLabel: '{{level}}, {{percent}}% poziomu szczytu',
    delayLabel: '{{name}}: mediana opóźnienia {{minutes}} min',
  },
  tooltip: {
    level: 'Poziom: {{level}}',
    intensity: 'Natężenie: {{value}}',
    usual: 'Poziom szczytu: {{value}}',
    noBaseline: 'Brak punktu odniesienia',
    outdated: 'Nieaktualny odczyt',
    age: 'Wiek odczytu: {{minutes}} min',
    stop: '{{name}}',
    median: 'Mediana opóźnienia: {{minutes}} min',
    trips: 'Pojazdów: {{count}}',
  },
  credits: {
    lead: 'Dane na żywo:',
    tristar: 'ZDiZ Gdynia TRISTAR (drogi)',
    delaysSuffix: '(opóźnienia)',
  },
};
