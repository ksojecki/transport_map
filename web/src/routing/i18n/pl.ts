export const pl = {
  page: {
    title: 'Połączenia komunikacji miejskiej',
    subtitle: 'Rozkładowe połączenia od wskazanego adresu',
  },
  address: {
    title: 'Punkt początkowy',
    label: 'Adres w Trójmieście i okolicach',
    placeholder: 'np. Jana z Kolna 1',
    saved: 'Zapisane',
    search: 'Szukaj adresu',
    suggestions: 'Podpowiedzi',
    listLabel: 'Podpowiedzi adresów',
    notFound:
      'Nie znaleziono adresu w Trójmieście ani okolicznych gminach. Sprawdź wpis i spróbuj ponownie.',
    markerPopup: 'Punkt początkowy: {{address}}',
  },
  travel: {
    title: 'Podróż',
    date: 'Data',
    time: 'Godzina',
    selectHour: 'Wybierz godzinę',
    selectMinute: 'Wybierz minutę',
    changeHour: 'Zmień godzinę',
    journeyLimit: 'Maksymalny czas podróży',
    minutes: '{{value}} min',
    help: 'Pokaż pomoc',
    walk: 'Dojście pieszo',
    walkValue: '{{minutes}} min · do {{meters}} m',
    minimumTransfer: 'Zapas na przesiadkę',
    hint: 'Maksymalny czas ponp dróży obejmuje dojście z adresu, oczekiwanie, przejazdy i przesiadki. Dojście liczone jest po linii prostej z prędkością 1,2 m/s; przesiadka może wymagać do 2 min dojścia (maks. 144 m), doliczanych do minimalnego czasu przesiadki.',
    walkHint:
      'Ten sam czas dojścia określa dojście od adresu i maksymalny zasięg dojścia od przystanków do celu. Promień okręgu może być mniejszy, aby dojście do celu zmieściło się w maksymalnym czasie podróży.',
  },
  results: {
    searching: 'Wyszukiwanie połączeń',
    availabilityFailed: 'Nie udało się pobrać dostępnych dat i godzin podróży.',
    availabilityNone: 'Brak dostępnych danych rozkładowych komunikacji miejskiej.',
    needAddress: 'Ustaw adres, aby wyznaczyć przystanki początkowe.',
    invalidInput: 'Sprawdź datę i godzinę podróży.',
    failed: 'Nie udało się obliczyć połączeń: {{message}}',
    serverError: 'Błąd serwera (HTTP {{status}})',
    invalidResponse: 'Serwer zwrócił nieprawidłową odpowiedź.',
    status: {
      outside_coverage: 'Data poza okresem dostępnych danych GTFS.',
      no_active_service: 'Brak aktywnych kursów dla wybranej daty i godziny.',
      no_origin_stops: 'Brak przystanków w zadanym czasie dojścia od adresu.',
    },
    providerOutside:
      'Brak danych rozkładowych dla {{provider}} w wybranym dniu (dostępne: {{start}} – {{end}}).',
    providerOutsideUnknown: 'Brak danych rozkładowych dla {{provider}} w wybranym dniu.',
  },
  map: {
    title: 'Legenda',
    aria: 'Mapa połączeń',
    includeTransfers: 'Uwzględnij przesiadki',
    includeRail: 'Uwzględnij kolej',
    originStop: 'Przystanek początkowy: {{name}}',
    destination: '{{name}} — {{minutes}} min',
    contour: '{{minutes}} min',
    attribution: '© OpenStreetMap contributors',
  },
  legend: {
    aria: 'Legenda mapy',
    basemap: 'Podkład mapy jest czarno-biały; kolorowe obszary pokazują zasięg.',
    gradient: 'Czas podróży: 0 min — 90 min',
    withoutTransfers:
      'Bez zaznaczenia: tylko połączenia bezpośrednie, ich zasięg i przystanki początkowe.',
    withTransfers: 'Zaznaczenie pokazuje także połączenia i zasięg z przesiadką.',
    tram: 'Tramwaj',
    bus: 'Autobus',
    trolleybus: 'Trolejbus',
    rail: 'Kolej',
    walk: 'Na pieszo',
    points: 'Okrąg: przystanek; okrąg z białą obwódką: miejsce przesiadki',
  },
};

export type RoutingResource = typeof pl;
