export const pagesResources = {
  en: {
    idea: {
      title: 'The 15-minute city',
      lead: 'The 15-minute city is the idea that daily needs should be reachable within about a quarter of an hour of home.',
      whyTitle: 'Why this map',
      whyText:
        'A city should offer public transport good enough to live without a car. The map shows which stops you can reach from an address within a time you choose.',
      readingTitle: 'How to read the result',
      readingText:
        'The coloured area is the reach. Colours show travel time, and lines show the connections used. Results are indicative and based on published GTFS feeds.',
      limitsTitle: 'What it does not show',
      limits: [
        'Walking is a straight-line estimate.',
        'Only the listed timetable feeds are used.',
        'Real-time delays are not included.',
      ],
      cta: 'Open the map',
    },
    landing: {
      title: 'Tricity Public Transport Coverage',
      lead: 'See which stops you can reach by public transport from any address in the Tricity, and how that compares with the 15-minute city.',
      cta: 'Open the map',
      readIdea: 'Read the idea',
      imageAlt: 'Heat map of Tricity stops reachable by public transport from an address',
    },
    sources: {
      title: 'Data and sources',
      description: 'Where the data behind the map comes from and how results are calculated.',
      gtfsTitle: 'Timetables (GTFS)',
      gtfsText: 'Timetables come from the published GTFS feeds of these operators:',
      geocodingTitle: 'Address search',
      geocodingText: 'Addresses are searched in a local index built from OpenStreetMap data.',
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
    idea: {
      title: 'Miasto 15-minutowe',
      lead: 'Miasto 15-minutowe to idea, według której codzienne potrzeby powinny być osiągalne w ciągu mniej więcej kwadransa od domu.',
      whyTitle: 'Dlaczego ta mapa',
      whyText:
        'Miasto powinno oferować komunikację publiczną na tyle dobrą, by dało się żyć bez samochodu. Mapa pokazuje, do których przystanków dojedziesz z wybranego adresu w wybranym czasie.',
      readingTitle: 'Jak czytać wynik',
      readingText:
        'Kolorowy obszar to zasięg. Kolory pokazują czas przejazdu, a linie – użyte połączenia. Wyniki są orientacyjne i opierają się na opublikowanych danych GTFS.',
      limitsTitle: 'Czego mapa nie pokazuje',
      limits: [
        'Dojście pieszo jest szacowane w linii prostej.',
        'Uwzględniane są wyłącznie wymienione rozkłady GTFS.',
        'Nie uwzględniamy opóźnień w czasie rzeczywistym.',
      ],
      cta: 'Otwórz mapę',
    },
    landing: {
      title: 'Zakres transportu miejskiego w Trójmieście',
      lead: 'Zobacz, do których przystanków dojedziesz komunikacją publiczną z dowolnego adresu w Trójmieście i jak to wypada na tle miasta 15-minutowego.',
      cta: 'Otwórz mapę',
      readIdea: 'Przeczytaj o idei',
      imageAlt:
        'Mapa cieplna przystanków Trójmiasta osiągalnych komunikacją publiczną z wybranego adresu',
    },
    sources: {
      title: 'Dane i źródła',
      description: 'Skąd pochodzą dane stojące za mapą i jak liczone są wyniki.',
      gtfsTitle: 'Rozkłady jazdy (GTFS)',
      gtfsText: 'Rozkłady pochodzą z opublikowanych danych GTFS tych przewoźników:',
      geocodingTitle: 'Wyszukiwanie adresów',
      geocodingText: 'Adresów szukamy w lokalnym indeksie zbudowanym z danych OpenStreetMap.',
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
