export const pagesResources = {
  en: {
    landing: {
      title: 'Tricity Public Transport Coverage',
      lead: 'See which stops of Tricity public transport you can reach from any address.',
      why: 'A city should offer public transport good enough to live without a car. This map shows how close we are.',
      cta: 'Open the map',
      imageAlt: 'Heat map of Tricity stops reachable by public transport from an address',
    },
    sources: {
      title: 'Data and sources',
      description: 'Where the data behind the map comes from and how results are calculated.',
      gtfsTitle: 'Timetables (GTFS)',
      gtfsText: 'Timetables come from the published GTFS feeds of these operators:',
      geocodingTitle: 'Address search',
      geocodingText:
        'Addresses are searched in a local index built from OpenStreetMap data. When the index has no match, these geocoding services answer instead:',
      geocodingAttributionBefore: 'Address data © ',
      geocodingAttributionLink: 'OpenStreetMap contributors',
      geocodingAttributionAfter: ', available under the Open Database Licence (ODbL).',
      tilesTitle: 'Base map',
      tilesText:
        'The base map is served from this site as vector tiles cut from the Protomaps basemap build. It is derived from OpenStreetMap data and published under the Open Database Licence (ODbL).',
      tilesAttribution: '© OpenStreetMap contributors',
      methodologyTitle: 'Methodology',
      methodology: [
        'Walking is estimated in a straight line. The result ignores footpaths and obstacles.',
        'Results use GTFS data for trams, buses and trolleybuses, with rail connections available when selected. Calculations respect the calendar, boarding and alighting rules and the chosen transfer time.',
      ],
      polregioBefore: 'POLREGIO data comes from POLREGIO S.A. (',
      polregioLink: 'timetable information',
      polregioAfter: '). POLREGIO S.A. is not responsible for how it is used.',
    },
  },
  pl: {
    landing: {
      title: 'Zakres transportu miejskiego w Trójmieście',
      lead: 'Zobacz, do których przystanków trójmiejskiej komunikacji publicznej dojedziesz z dowolnego adresu.',
      why: 'Miasto powinno oferować komunikację publiczną na tyle dobrą, by dało się żyć bez samochodu. Ta mapa pokazuje, jak blisko jesteśmy.',
      cta: 'Otwórz mapę',
      imageAlt:
        'Mapa cieplna przystanków Trójmiasta osiągalnych komunikacją publiczną z wybranego adresu',
    },
    sources: {
      title: 'Dane i źródła',
      description: 'Skąd pochodzą dane stojące za mapą i jak liczone są wyniki.',
      gtfsTitle: 'Rozkłady jazdy (GTFS)',
      gtfsText: 'Rozkłady pochodzą z opublikowanych danych GTFS tych przewoźników:',
      geocodingTitle: 'Wyszukiwanie adresów',
      geocodingText:
        'Adresów szukamy w lokalnym indeksie zbudowanym z danych OpenStreetMap. Gdy indeks nic nie znajdzie, odpowiadają te usługi geokodowania:',
      geocodingAttributionBefore: 'Dane adresowe © ',
      geocodingAttributionLink: 'współtwórcy OpenStreetMap',
      geocodingAttributionAfter: ', dostępne na licencji Open Database Licence (ODbL).',
      tilesTitle: 'Mapa podkładowa',
      tilesText:
        'Mapa podkładowa jest serwowana z tej strony jako kafelki wektorowe wycięte z kompilacji Protomaps basemap. Powstała z danych OpenStreetMap i jest udostępniana na licencji Open Database Licence (ODbL).',
      tilesAttribution: '© współtwórcy OpenStreetMap',
      methodologyTitle: 'Metodologia',
      methodology: [
        'Dojście jest szacowane w linii prostej. Wynik nie uwzględnia przebiegu chodników ani przeszkód.',
        'Wyniki wykorzystują dane GTFS dla tramwajów, autobusów i trolejbusów; połączenia kolejowe można włączyć. Obliczenia uwzględniają kalendarz, możliwość wejścia i wyjścia oraz zadany czas przesiadki.',
      ],
      polregioBefore: 'Dane POLREGIO pochodzą od POLREGIO S.A. (',
      polregioLink: 'informacja o rozkładzie jazdy',
      polregioAfter: '). POLREGIO S.A. nie ponosi odpowiedzialności za ich wykorzystanie.',
    },
  },
};
