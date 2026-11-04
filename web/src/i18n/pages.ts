export const pagesResources = {
  en: {
    landing: {
      title: 'Czy mam jakiś autobus?',
      lead: 'Enter an address and see where you can get by public transport within 30 minutes. Do not become a slave to your car. It covers the Tricity and its surroundings only.',
      cta: 'Check an address',
      imageAlt: 'Map of Tricity showing how far you can travel by public transport',
      whyTitle: 'Where this map comes from',
      why: [
        'I am looking for a flat in the Tricity. I can see the photos, the price and a nice description. But I cannot tell whether I could get to work in a reasonable time without a car. Is anything running at 5 on Saturday?',
        'This map shows whether you live somewhere well connected, or whether you are a slave to your car because you live in a bus desert.',
      ],
      audienceTitle: 'Who it is for',
      audience: [
        'People looking for a new flat.',
        'People interested in giving up the car for public transport.',
        'Officials planning public transport in the city.',
      ],
      examplesTitle: 'Extreme examples',
      examplesText:
        'Both examples use the settings the map starts with: 30 minutes of travel, up to 5 minutes on foot to a stop, 2 minutes per transfer, transfers and rail on. Departure: Monday, 7:00.',
      goodTitle: 'Not bad: Bulońska 2, Gdańsk',
      goodText:
        'A 5-minute walk gets you to seven stops in Migowo and Królewskie Wzgórze. In 30 minutes from there you reach 92 stops, including Gdańsk Główny.',
      goodAlt:
        'The 30-minute reach from Bulońska 2 covers Migowo, Wrzeszcz and central Gdańsk, which gives a wide reach.',
      weakTitle: 'Nothing runs here: Złotowska 21, Gdańsk',
      weakText:
        'A 5-minute walk gets you to one stop, Kukawka. At 7:00 you cannot reach any other stop within 30 minutes from there. Five minutes later the map shows one: Iławska.',
      weakAlt: 'You have to either walk much further or get in a car to get anywhere',
      readingTitle: 'How to read the map',
      readingText:
        'The coloured area is your reach. The colour shows how long the trip takes: green means a short ride, yellow and red a longer one. Lines show the routes of the vehicles that take you there.',
      limitsTitle: 'Simplifications',
      dataTitle: 'Data',
      limits: [
        'Only the Tricity and the surrounding municipalities are covered. An address elsewhere will not be found.',
        'Walking to a stop is measured in a straight line, which is an approximation. In reality it may be longer, or even impossible because of terrain obstacles.',
        'Only the GTFS timetables listed below are used, for trams, buses, trolleybuses and, when selected, rail. Calculations respect the calendar, boarding and alighting rules and the chosen transfer time.',
        'We do not see delays, traffic jams or diversions. This is an illustrative map.',
      ],
      timetablesTitle: 'Timetables (GTFS)',
      polregioBefore: 'POLREGIO data comes from POLREGIO S.A. (',
      polregioLink: 'timetable information',
      polregioAfter: '). POLREGIO S.A. is not responsible for how it is used.',
      addressesTitle: 'Address search',
      addressesBefore: 'A local index built from address data © ',
      osmContributors: 'OpenStreetMap contributors',
      odbl: ', available under the Open Database Licence (ODbL).',
      basemapTitle: 'Base map',
      basemapBefore: ' vector tiles served from this site, derived from data © ',
      mapCta: 'Open the map',
      scrollCue: 'Where this map comes from',
    },
  },
  pl: {
    landing: {
      title: 'Czy mam jakiś autobus?',
      lead: 'Wpisz adres i zobacz dokąd dojedziesz komunikacją miejską w ciągu 30 minut. Nie pozwól, abyś był niewolnikiem samochodu. Działa tylko w Trójmieście i okolicach.',
      cta: 'Sprawdź adres',
      imageAlt: 'Mapa Trójmiasta pokazująca, jak daleko dojedziesz komunikacją publiczną',
      whyTitle: 'Skąd ta mapa',
      why: [
        'Szukam mieszkania w Trójmieście. Mogę zobaczyć zdjęcia, cenę oraz ładny opis. Ale nie dowiem się czy będę mógł dojechać do pracy w rozsądnym czasie bez samochodu. Czy w sobotę o 5 coś jeździ?',
        'Dzięki tej mapie zobaczysz czy mieszkasz w dobrze skomunikowanym miejscu czy jesteś niewolnikiem samochodu, bo mieszkasz w autobusowej pustyni.',
      ],
      audienceTitle: 'Dla kogo',
      audience: [
        'Poszukujący nowego mieszkania.',
        'Zainteresowani porzuceniem samochodu na rzecz komunikacji publicznej.',
        'Urzędnicy, którzy planują transport publiczny w mieście.',
      ],
      examplesTitle: 'Skrajne przykłady',
      examplesText:
        'Oba przykłady używają ustawień, z którymi startuje mapa: 30 minut podróży, do 5 minut pieszo na przystanek, 2 minuty na przesiadkę, przesiadki i kolej włączone. Wyjazd: poniedziałek, 7:00.',
      goodTitle: 'Nie jest źle: Bulońska 2, Gdańsk',
      goodText:
        'W 5 minut dojdziesz do siedmiu przystanków na Migowie i Królewskim Wzgórzu. W 30 minut dotrzesz stamtąd do 92 przystanków, w tym do Dworca Głównego.',
      goodAlt:
        'Zasięg 30 minut z ulicy Bulońskiej 2 obejmuje Migowo, Wrzeszcz i Śródmieście Gdańska, co daje spory zasięg.',
      weakTitle: 'Nic tu nie jeździ: Złotowska 21, Gdańsk',
      weakText:
        'W 5 minut dojdziesz do jednego przystanku, Kukawka. O 7:00 nie dojedziesz stamtąd w 30 minut do żadnego innego przystanku. Pięć minut później mapa pokaże jeden: Iławska.',
      weakAlt: 'Musisz albo dłużej iść pieszo albo wsiąść w samochód, aby gdziekolwiek dojechać',
      readingTitle: 'Jak czytać mapę',
      readingText:
        'Kolorowy obszar to twój zasięg. Kolor mówi, ile trwa podróż: zielony oznacza krótką jazdę, żółty i czerwony coraz dłuższą. Linie pokazują trasy pojazdów, którymi tam dojedziesz.',
      limitsTitle: 'Uproszczenia',
      dataTitle: 'Dane',
      limits: [
        'Obejmujemy tylko Trójmiasto i okoliczne gminy. Adresu spoza tego obszaru nie znajdziesz.',
        'Dojście na przystanek liczymy w linii prostej, stanowi to przybliżenie. W rzeczywistości może być dłuższe lub nawet niemożliwe z powodu przeszkód terenowych.',
        'Używamy tylko rozkładów GTFS wymienionych poniżej, dla tramwajów, autobusów, trolejbusów i, po włączeniu, kolei. Obliczenia uwzględniają kalendarz, możliwość wejścia i wyjścia oraz zadany czas przesiadki.',
        'Nie widzimy opóźnień, korków ani objazdów. Jest to mapa poglądowa.',
      ],
      timetablesTitle: 'Rozkłady jazdy (GTFS)',
      polregioBefore: 'Dane POLREGIO pochodzą od POLREGIO S.A. (',
      polregioLink: 'informacja o rozkładzie jazdy',
      polregioAfter: '). POLREGIO S.A. nie ponosi odpowiedzialności za ich wykorzystanie.',
      addressesTitle: 'Wyszukiwanie adresów',
      addressesBefore: 'Lokalny indeks zbudowany z danych adresowych © ',
      osmContributors: 'współtwórcy OpenStreetMap',
      odbl: ', dostępnych na licencji Open Database Licence (ODbL).',
      basemapTitle: 'Mapa podkładowa',
      basemapBefore: ' kafelki wektorowe serwowane z tej strony, powstałe z danych © ',
      mapCta: 'Otwórz mapę',
      scrollCue: 'Skąd ta mapa',
    },
  },
};
